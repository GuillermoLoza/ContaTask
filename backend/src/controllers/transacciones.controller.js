import { Transaccion } from '../models/Transaccion.js';
import { Cliente } from '../models/Cliente.js';
import { DocumentoSustento } from '../models/DocumentoSustento.js';
import { HistorialAuditoria } from '../models/HistorialAuditoria.js';
import { TransaccionView } from '../views/transaccion.view.js';
import { ResponseView } from '../views/response.view.js';

const TIPOS_OPERACION_VALIDOS = new Set(['COMPRA', 'VENTA', 'GASTO_BANCARIZADO', 'SERVICIO', 'INGRESO']);

/**
 * Controlador de Transacciones y Evaluación de Sustentos (Patrón MVC con Knex)
 */
export async function getTransacciones(req, res, next) {
  try {
    const { clienteId, ruc, periodo, estado, requiereBancarizacion } = req.query;

    // Control de aislamiento: Si el usuario es CLIENTE, forzar filtro por su propio RUC (RF-C05 Criterio 4)
    if (req.user.rol === 'CLIENTE') {
      const clientRecord = await Cliente.findByRuc(req.user.ruc);
      if (!clientRecord || clientRecord.activo === 0 || clientRecord.activo === false) {
        return ResponseView.error(res, 'Acceso al portal deshabilitado: Su empresa se encuentra inactiva en el sistema.', 403);
      }
      // Si intentó consultar otro clienteId, denegar con 403
      if (clienteId && Number(clienteId) !== clientRecord.id) {
        return ResponseView.error(res, 'Acceso denegado a transacciones de terceros', 403);
      }
    }

    // Invocar Modelo
    const transacciones = await Transaccion.findAll({
      clienteId: req.user.rol === 'CLIENTE' ? undefined : clienteId,
      ruc: req.user.rol === 'CLIENTE' ? req.user.ruc : ruc,
      periodo,
      estado,
      requiereBancarizacion
    });

    // Delegar a la Vista
    return TransaccionView.renderList(res, transacciones);
  } catch (error) {
    next(error);
  }
}

export async function getTransaccionById(req, res, next) {
  try {
    const { id } = req.params;

    const transaccion = await Transaccion.findById(id);

    if (!transaccion) {
      return ResponseView.error(res, 'Transacción no encontrada', 404);
    }

    // Verificación de aislamiento de cliente
    if (req.user.rol === 'CLIENTE' && transaccion.cliente_ruc !== req.user.ruc) {
      return ResponseView.error(res, 'Acceso denegado: No puede consultar transacciones de otros clientes', 403);
    }

    // Documentos adjuntos e historial de auditoría vía Modelos
    const documentos = await DocumentoSustento.findByTransaccionId(transaccion.id);
    const historial = await HistorialAuditoria.findByTransaccionId(transaccion.id);

    return TransaccionView.renderDetail(res, transaccion, documentos, historial);
  } catch (error) {
    next(error);
  }
}

/**
 * Evaluación de documentos por el Contador (RF-C04)
 * Aprobación -> 'VALIDADO'
 * Rechazo con motivo -> 'RECHAZADO'
 */
export async function evaluarTransaccion(req, res, next) {
  try {
    const { id } = req.params;
    const { accion, motivo } = req.body; // accion: 'APROBAR' | 'RECHAZAR'

    if (!accion || !['APROBAR', 'RECHAZAR'].includes(accion)) {
      return ResponseView.error(res, 'Acción inválida. Debe ser APROBAR o RECHAZAR', 400);
    }

    if (accion === 'RECHAZAR' && (!motivo || !motivo.trim())) {
      return ResponseView.error(res, 'Debe especificar el motivo de rechazo de la observación', 400);
    }

    const trx = await Transaccion.findById(id);
    if (!trx) {
      return ResponseView.error(res, 'Transacción no encontrada', 404);
    }

    const estadoAnterior = trx.estado_sustento;
    const nuevoEstado = accion === 'APROBAR' ? 'VALIDADO' : 'RECHAZADO';

    // 1. Actualizar estado de la transacción (Modelo Transaccion)
    await Transaccion.updateEstado(trx.id, nuevoEstado, motivo || null);

    // 2. Actualizar estado de revisión del sustento (Modelo DocumentoSustento)
    await DocumentoSustento.updateRevision(
      trx.id,
      accion === 'APROBAR' ? 'APROBADO' : 'RECHAZADO',
      motivo || null
    );

    // 3. Registrar auditoría (Modelo HistorialAuditoria)
    await HistorialAuditoria.create({
      transaccionId: trx.id,
      usuarioId: req.user.id,
      accion: `EVALUACION_${accion}`,
      estadoAnterior,
      estadoNuevo: nuevoEstado,
      motivo: motivo || 'Conforme con la normativa tributaria'
    });

    // 4. Delegar a la Vista
    return TransaccionView.renderEvaluationResult(res, trx.id, nuevoEstado, accion);
  } catch (error) {
    next(error);
  }
}

/**
 * Crear un nuevo registro de documento (transacción pendiente de sustento) por el Contador
 * para que el cliente pueda subir su archivo adjunto desde el portal.
 */
export async function createTransaccion(req, res, next) {
  try {
    const {
      cliente_id,
      periodo,
      tipo_operacion = 'COMPRA',
      comprobante_tipo = 'FACTURA',
      numero_comprobante,
      emisor_ruc = '',
      emisor_razon_social = '',
      fecha_emision,
      moneda = 'PEN',
      monto_total,
      monto_igv,
      requiere_bancarizacion,
      observaciones = ''
    } = req.body || {};

    if (!cliente_id) {
      return ResponseView.error(res, 'Debe seleccionar un cliente', 400);
    }

    const cliente = await Cliente.findById(cliente_id);
    if (!cliente) {
      return ResponseView.error(res, 'Cliente no encontrado', 404);
    }

    const periodoClean = String(periodo || '').trim();
    if (!/^\d{4}-\d{2}$/.test(periodoClean)) {
      return ResponseView.error(res, 'El periodo fiscal debe tener formato YYYY-MM', 400);
    }

    const numeroClean = String(numero_comprobante || '').trim();
    if (!numeroClean) {
      return ResponseView.error(res, 'Debe ingresar el número de comprobante o documento', 400);
    }

    const montoNum = Number(monto_total);
    if (!Number.isFinite(montoNum) || montoNum < 0) {
      return ResponseView.error(res, 'El monto total debe ser un número válido mayor o igual a 0', 400);
    }

    const tipoOpClean = String(tipo_operacion || 'COMPRA').trim().toUpperCase();
    if (!TIPOS_OPERACION_VALIDOS.has(tipoOpClean)) {
      return ResponseView.error(res, 'Tipo de operación inválido', 400);
    }

    const monedaClean = String(moneda || 'PEN').trim().toUpperCase();
    const igvNum =
      monto_igv !== undefined && monto_igv !== null && monto_igv !== ''
        ? Number(monto_igv)
        : Math.round((montoNum - montoNum / 1.18) * 100) / 100;

    const fechaClean =
      String(fecha_emision || '').trim() || new Date().toISOString().slice(0, 10);

    const bancarizado =
      requiere_bancarizacion !== undefined
        ? Boolean(requiere_bancarizacion)
        : (monedaClean === 'PEN' && montoNum >= 2000) || (monedaClean === 'USD' && montoNum >= 500);

    const newId = await Transaccion.create({
      cliente_id: Number(cliente_id),
      periodo: periodoClean,
      tipo_operacion: tipoOpClean,
      comprobante_tipo: String(comprobante_tipo || 'FACTURA').trim().toUpperCase(),
      numero_comprobante: numeroClean,
      emisor_ruc: String(emisor_ruc || '').trim() || null,
      emisor_razon_social: String(emisor_razon_social || '').trim() || null,
      fecha_emision: fechaClean,
      moneda: monedaClean,
      monto_total: Math.round(montoNum * 100) / 100,
      monto_igv: Number.isFinite(igvNum) ? Math.round(igvNum * 100) / 100 : 0,
      requiere_bancarizacion: bancarizado ? 1 : 0,
      estado_sustento: 'INFORMACION_INCOMPLETA',
      observaciones: String(observaciones || '').trim() || null
    });

    await HistorialAuditoria.create({
      transaccionId: newId,
      usuarioId: req.user.id,
      accion: 'CREACION_DOCUMENTO',
      estadoAnterior: null,
      estadoNuevo: 'INFORMACION_INCOMPLETA',
      motivo: String(observaciones || '').trim() || `Registro de documento ${numeroClean} creado por el contador`
    });

    const transaccion = await Transaccion.findById(newId);
    return ResponseView.success(
      res,
      {
        message: 'Registro de documento creado. El cliente ya puede subir su adjunto.',
        transaccion
      },
      201
    );
  } catch (error) {
    next(error);
  }
}
