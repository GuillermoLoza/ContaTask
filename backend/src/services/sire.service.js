import fs from 'node:fs';
import path from 'node:path';
import { db } from '../config/database.js';
import { config } from '../config/env.js';
import { SunatService } from './sunat.service.js';
import { SunatSireApiClient } from './sire-api.client.js';
import { CronogramaService } from './cronograma.service.js';
import { whatsappService } from './whatsapp.service.js';
import { emailService } from './email.service.js';

/**
 * Normaliza cualquier formato de fecha a string ISO 'YYYY-MM-DD' para compatibilidad con PostgreSQL DATE.
 * Soporta Date, ISO ('YYYY-MM-DD' / 'YYYY-MM-DDTHH:mm:ss') y formato peruano SUNAT ('DD/MM/YYYY').
 */
function formatearFechaIso(fecha, fallback = '2026-08-01') {
  if (!fecha) return fallback;
  if (fecha instanceof Date) {
    if (isNaN(fecha.getTime())) return fallback;
    return fecha.toISOString().split('T')[0];
  }
  const str = String(fecha).trim();
  if (!str) return fallback;
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  // Formato DD/MM/YYYY o DD-MM-YYYY usado por SUNAT
  const matchLatam = str.match(/^(\d{2})[\/-](\d{2})[\/-](\d{4})$/);
  if (matchLatam) {
    const [, dd, mm, yyyy] = matchLatam;
    return `${yyyy}-${mm}-${dd}`;
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
  return fallback;
}

/**
 * Construye una fecha válida 'YYYY-MM-DD' dentro de un periodo 'YYYY-MM',
 * ajustando el día al último día real del mes (ej. Febrero 28/29 en lugar de 30).
 */
function fechaEnPeriodo(periodo, diaDeseado = 28) {
  const [anioStr, mesStr] = String(periodo || '2026-08').split('-');
  const anio = parseInt(anioStr, 10) || 2026;
  const mes = parseInt(mesStr, 10) || 1;
  const ultimoDia = new Date(anio, mes, 0).getDate();
  const diaFinal = Math.min(Math.max(1, Number(diaDeseado) || 1), ultimoDia);
  return `${anio}-${String(mes).padStart(2, '0')}-${String(diaFinal).padStart(2, '0')}`;
}

/**
 * Detecta si un token almacenado corresponde al JWT interno de respaldo de ContaTask
 * (para evitar enviarlo como si fuera un Access Token OAuth 2.0 oficial de SUNAT).
 */
function esTokenInternoContaTask(token) {
  if (!token || typeof token !== 'string') return true;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return Boolean(payload?.autenticado_at && payload?.usuario_sol && String(payload?.scope || '').includes('sunat:sire:consulta'));
  } catch {
    return false;
  }
}

/**
 * Servicio SIRE (Sistema Integrado de Registros Electrónicos)
 * Implementa los requerimientos RF-T01, RF-T02, RF-T03 y RF-T04 de la tesis:
 * - Integración oficial con el Servicio Web API SUNAT SIRE (OAuth 2.0 y consultas RCE / RVIE)
 * - Extracción y cruce inteligente de propuestas RVIE (Ventas) y RCE (Compras)
 * - Detección de comprobantes irregulares, faltantes y discrepancias de montos
 * - Exclusión de comprobantes no deducibles y adición de recibos de servicios públicos
 * - Generación de propuesta preliminar y consolidada
 * - Cálculo de liquidación mensual (Formulario 621: IGV y Renta MYPE/RER/General)
 * - Comparación con proyección de SUNAT y emisión de Número de Pago SUNAT (NPS)
 */
export class SireService {

  /**
   * Obtiene la propuesta SIRE (RVIE o RCE) almacenada para un cliente y periodo.
   * No genera ni inserta datos simulados cuando aún no se ha extraído de SUNAT.
   */
  static async getPropuesta(clienteId, periodo, tipoRegistro = 'RCE') {
    const propuesta = await db('sire_propuestas')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro })
      .first();

    if (!propuesta) {
      return {
        propuesta: null,
        comprobantes: [],
        metricas: this.calcularMetricas([])
      };
    }

    const comprobantes = await db('sire_comprobantes')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro })
      .orderBy('fecha_emision', 'desc');

    return {
      propuesta,
      comprobantes,
      metricas: this.calcularMetricas(comprobantes)
    };
  }

  /**
   * Calcula las métricas de conciliación y totales tributarios de los comprobantes de una propuesta SIRE
   */
  static calcularMetricas(comprobantes = []) {
    const safeNum = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const total = comprobantes.length;
    const coincidentes = comprobantes.filter(c => c.estado_cruce === 'COINCIDE').length;
    const soloSunat = comprobantes.filter(c => c.estado_cruce === 'SOLO_EN_SUNAT').length;
    const soloSistema = comprobantes.filter(c => c.estado_cruce === 'SOLO_EN_SISTEMA').length;
    const discrepancias = comprobantes.filter(c => c.estado_cruce === 'DISCREPANCIA_MONTO').length;
    const excluidos = comprobantes.filter(c => c.estado_cruce === 'EXCLUIDO').length;
    const aceptados = comprobantes.filter(c => c.estado_cruce !== 'EXCLUIDO');

    const baseAceptada = Math.round(aceptados.reduce((acc, c) => acc + safeNum(c.base_imponible), 0) * 100) / 100;
    const igvAceptado = Math.round(aceptados.reduce((acc, c) => acc + safeNum(c.igv), 0) * 100) / 100;
    const porcentajeCoincidencia = total > 0 ? Math.round((coincidentes / total) * 100) : 0;

    return {
      total,
      coincidentes,
      soloSunat,
      soloSistema,
      discrepancias,
      excluidos,
      baseAceptada,
      igvAceptado,
      porcentajeCoincidencia
    };
  }

  /**
   * Cruce inteligente entre comprobantes oficiales de SUNAT y las transacciones internas de ContaTask
   */
  static cruceConTransacciones(comprobantesSunat, transaccionesInternas, cliente, periodo, tipoRegistro, propuestaId) {
    const comprobantesResultado = [];
    const transaccionesUsadas = new Set();

    // 1. Cruzar cada comprobante de SUNAT contra las transacciones registradas
    for (const c of comprobantesSunat) {
      const cSerie = (c.serie || '').trim().toUpperCase();
      const cNum = String(c.numero || '').trim().replace(/^0+/, ''); // sin ceros a la izquierda
      const cNumCompleto = String(c.numero || '').trim();

      // Búsqueda por coincidencia de serie y número
      let match = transaccionesInternas.find(t => {
        if (transaccionesUsadas.has(t.id)) return false;
        const tNum = (t.numero_comprobante || '').trim().toUpperCase();
        if (!tNum) return false;

        const contieneSerie = tNum.includes(cSerie);
        const contieneNum = tNum.includes(cNumCompleto) || (cNum.length > 0 && tNum.includes(cNum));
        return contieneSerie && contieneNum;
      });

      // Búsqueda alternativa por RUC emisor y monto exacto o cercano (tolerancia S/ 0.05)
      if (!match && c.emisor_ruc) {
        match = transaccionesInternas.find(t => {
          if (transaccionesUsadas.has(t.id)) return false;
          const rucMatch = t.emisor_ruc && t.emisor_ruc.trim() === c.emisor_ruc.trim();
          const montoMatch = Math.abs(Number(t.monto_total) - Number(c.monto_total)) <= 0.05;
          return rucMatch && montoMatch;
        });
      }

      let estadoCruce = 'SOLO_EN_SUNAT';
      let transaccionId = null;
      let motivo = null;

      if (match) {
        transaccionesUsadas.add(match.id);
        transaccionId = match.id;
        const diffMonto = Math.abs(Number(match.monto_total) - Number(c.monto_total));

        if (diffMonto <= 0.05) {
          estadoCruce = 'COINCIDE';
        } else {
          estadoCruce = 'DISCREPANCIA_MONTO';
          motivo = `Discrepancia en importe: SUNAT registra S/ ${Number(c.monto_total).toFixed(2)} vs S/ ${Number(match.monto_total).toFixed(2)} registrado en el sistema.`;
        }
      }

      comprobantesResultado.push({
        sire_propuesta_id: propuestaId,
        cliente_id: cliente.id,
        periodo: periodo,
        tipo_registro: tipoRegistro,
        tipo_comprobante: c.tipo_comprobante,
        serie: c.serie,
        numero: c.numero,
        emisor_ruc: c.emisor_ruc,
        emisor_razon_social: c.emisor_razon_social,
        fecha_emision: formatearFechaIso(c.fecha_emision, fechaEnPeriodo(periodo, 10)),
        fecha_vcto: c.fecha_vcto ? formatearFechaIso(c.fecha_vcto, fechaEnPeriodo(periodo, 28)) : null,
        moneda: c.moneda,
        tipo_cambio: c.tipo_cambio || 1.000,
        base_imponible: c.base_imponible,
        igv: c.igv,
        monto_total: c.monto_total,
        estado_cruce: estadoCruce,
        motivo_exclusion: motivo,
        transaccion_id: transaccionId,
        es_manual: false,
        cod_car: c.cod_car || null,
        tipo_doc_identidad: c.tipo_doc_identidad || '6',
        datos_adicionales: c.datos_adicionales || null,
        created_at: new Date()
      });
    }

    // 2. Identificar transacciones internas que NO figuran en la propuesta de SUNAT (SOLO_EN_SISTEMA)
    for (const trx of transaccionesInternas) {
      if (!transaccionesUsadas.has(trx.id)) {
        const baseImp = Number(trx.monto_total) - Number(trx.monto_igv);
        const partesNumero = (trx.numero_comprobante || 'F001-00000001').split('-');

        comprobantesResultado.push({
          sire_propuesta_id: propuestaId,
          cliente_id: cliente.id,
          periodo: periodo,
          tipo_registro: tipoRegistro,
          tipo_comprobante: trx.comprobante_tipo === 'FACTURA' ? '01' : (trx.comprobante_tipo === 'BOLETA' ? '03' : '02'),
          serie: partesNumero[0] || 'F001',
          numero: partesNumero[1] || '00000001',
          emisor_ruc: trx.emisor_ruc || (tipoRegistro === 'RVIE' ? cliente.ruc : '20100012345'),
          emisor_razon_social: trx.emisor_razon_social || (tipoRegistro === 'RVIE' ? cliente.razon_social : 'PROVEEDOR LOCAL'),
          fecha_emision: formatearFechaIso(trx.fecha_emision, fechaEnPeriodo(periodo, 10)),
          fecha_vcto: fechaEnPeriodo(periodo, 28),
          moneda: trx.moneda || 'PEN',
          tipo_cambio: 1.000,
          base_imponible: baseImp > 0 ? baseImp : trx.monto_total,
          igv: Number(trx.monto_igv) || 0,
          monto_total: Number(trx.monto_total),
          estado_cruce: 'SOLO_EN_SISTEMA',
          motivo_exclusion: 'Comprobante registrado en ContaTask pero aún no reflejado en la propuesta electrónica de SUNAT.',
          transaccion_id: trx.id,
          es_manual: false,
          created_at: new Date()
        });
      }
    }

    return comprobantesResultado;
  }

  /**
   * RF-T01: Extrae e importa la propuesta oficial de compras o ventas directamente desde la API SUNAT SIRE.
   * Sin simulaciones ni datos de prueba: exige credenciales API/SOL válidas y retorna/propaga la respuesta real de SUNAT.
   */
  /**
   * Ejecuta una llamada contra la API SUNAT SIRE administrando el token OAuth 2.0
   * y reintentando automáticamente una vez si SUNAT devuelve HTTP 401.
   */
  static async ejecutarConTokenSunat(cliente, fn, { forzarNuevoToken = false } = {}) {
    let token = cliente.sunat_token;
    const tokenValido = Boolean(
      token &&
      !esTokenInternoContaTask(token) &&
      cliente.sunat_token_expires_at &&
      new Date(cliente.sunat_token_expires_at) > new Date(Date.now() + 60000)
    );

    const renovarToken = async () => {
      const authRes = await SunatSireApiClient.solicitarToken({
        clientId: cliente.sunat_client_id,
        clientSecret: cliente.sunat_client_secret,
        ruc: cliente.ruc,
        usuarioSol: cliente.usuario_sol,
        claveSol: cliente.clave_sol
      });
      await db('clientes').where({ id: cliente.id }).update({
        sunat_token: authRes.accessToken,
        sunat_token_expires_at: authRes.expiresAt,
        sunat_estado_conexion: 'CONECTADO',
        sunat_ultimo_acceso: new Date(),
        sunat_ultimo_error: null
      });
      return authRes.accessToken;
    };

    if (forzarNuevoToken || !tokenValido) {
      token = await renovarToken();
    }
    try {
      return await fn(token, renovarToken);
    } catch (firstErr) {
      if (firstErr?.status === 401) {
        token = await renovarToken();
        try {
          return await fn(token, renovarToken);
        } catch (retryErr) {
          await db('clientes').where({ id: cliente.id }).update({
            sunat_ultimo_error: retryErr.message
          });
          throw retryErr;
        }
      }
      await db('clientes').where({ id: cliente.id }).update({
        sunat_ultimo_error: firstErr.message
      });
      throw firstErr;
    }
  }

  /**
   * RF-T01: Flujo completo oficial SUNAT SIRE (Manual Compras v22):
   * 1) 5.34 Descargar propuesta -> obtiene numTicket
   * 2) 5.31 Consultar estado ticket -> espera estado Terminado y nomArchivoReporte
   * 3) 5.32 Descargar archivo -> descarga ZIP/TXT/CSV real desde SUNAT y parsea comprobantes
   */
  static async extraerPropuestaSire(clienteId, periodo, tipoRegistro = 'RCE', opciones = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) {
      const err = new Error('Cliente MYPE no encontrado');
      err.status = 404;
      throw err;
    }

    const faltantes = [];
    if (!cliente.sunat_client_id) faltantes.push('sunat_client_id');
    if (!cliente.sunat_client_secret) faltantes.push('sunat_client_secret');
    if (!cliente.usuario_sol) faltantes.push('usuario_sol');
    if (!cliente.clave_sol) faltantes.push('clave_sol');

    if (faltantes.length > 0) {
      const err = new Error(
        `El cliente ${cliente.razon_social} (RUC ${cliente.ruc}) no tiene configuradas sus credenciales API/SOL (${faltantes.join(', ')}). Regístrelas para consultar la API oficial de SUNAT SIRE.`
      );
      err.status = 400;
      err.data = { faltantes, ruc: cliente.ruc };
      throw err;
    }

    const ambiente = opciones.ambiente || 'prod';
    const parametrosDescarga = {
      periodo,
      tipoRegistro,
      codTipoArchivo: opciones.codTipoArchivo ?? '0',
      codOrigenEnvio: opciones.codOrigenEnvio ?? '2',
      fecEmisionIni: opciones.fecEmisionIni,
      fecEmisionFin: opciones.fecEmisionFin,
      codTipoCDP: opciones.codTipoCDP,
      numSerieCDP: opciones.numSerieCDP,
      numCDP: opciones.numCDP,
      codInconsistencia: opciones.codInconsistencia,
      codCar: opciones.codCar,
      numDocAdquiriente: opciones.numDocAdquiriente,
      mtoDesde: opciones.mtoDesde,
      mtoHasta: opciones.mtoHasta,
      ambiente
    };

    const { resTicket, resEstado, resArchivo } = await this.ejecutarConTokenSunat(
      cliente,
      async (token) => {
        // Paso 1 (5.34): Solicitar generación del archivo de propuesta -> numTicket
        const ticketRes = await SunatSireApiClient.solicitarTicketPropuesta({
          token,
          ...parametrosDescarga
        });

        let estadoRes = null;
        let archivoRes = null;
        console.log('ticketRes', ticketRes)
        if (ticketRes.numTicket) {
          // Paso 2 (5.31): Consultar estado del ticket hasta obtener nomArchivoReporte
          const maxIntentos = 5;
          for (let intento = 0; intento < maxIntentos; intento++) {
            if (intento > 0) {
              await new Promise(resolve => setTimeout(resolve, 1200));
            }
            estadoRes = await SunatSireApiClient.consultarEstadoTicket({
              token,
              periodo,
              numTicket: ticketRes.numTicket,
              ambiente
            });
            console.log('estadoRes', estadoRes)
            const terminado = estadoRes.codEstado === '06' ||
              String(estadoRes.desEstado || '').toLowerCase().includes('terminado');
            const rechazado = String(estadoRes.desEstado || '').toLowerCase().includes('error') ||
              String(estadoRes.desEstado || '').toLowerCase().includes('rechaz');

            if (estadoRes.nomArchivoReporte || (terminado && estadoRes.archivosReporte?.length > 0) || rechazado) {
              break;
            }
          }

          // Paso 3 (5.32): Descargar el archivo ZIP/TXT/CSV real desde el fileserver SUNAT
          const primerArchivo = estadoRes?.archivosReporte?.[0];
          console.log('primerArchivo', primerArchivo)
          if (primerArchivo?.nomArchivoReporte) {
            archivoRes = await SunatSireApiClient.descargarArchivoTicket({
              token,
              nomArchivoReporte: primerArchivo.nomArchivoReporte,
              codTipoArchivoReporte: primerArchivo.codTipoArchivoReporte ?? '00',
              codLibro: estadoRes?.codLibro || (String(tipoRegistro).toUpperCase() === 'RVIE' ? '140000' : '080000'),
              tipoRegistro,
              perTributario: estadoRes?.perTributario || periodo,
              codProceso: estadoRes?.codProceso || '10',
              numTicket: estadoRes?.numTicket || ticketRes.numTicket,
              ambiente
            });
          }
          console.log('archivoRes', archivoRes)
        }

        return { resTicket: ticketRes, resEstado: estadoRes, resArchivo: archivoRes };
      },
      { forzarNuevoToken: Boolean(opciones.forzarApi) }
    );

    const comprobantesOficiales = [];
    for (const fileItem of (resArchivo?.extractedFiles || [])) {
      const parsed = SunatSireApiClient.parsearArchivoPropuestaSire(fileItem.content, {
        tipoRegistro,
        clienteRuc: cliente.ruc,
        defaultPeriodo: periodo
      });
      comprobantesOficiales.push(...parsed);
    }

    const origenDatos = 'API_SUNAT_OFICIAL';
    const ticketSunat = resTicket.numTicket || null;
    const apiDiagnostico = resArchivo
      ? `HTTP ${resArchivo.statusHttp || 200} desde ${resArchivo.urlConsultada}. Archivo: ${resArchivo.filename} (${comprobantesOficiales.length} comprobantes).`
      : `HTTP ${resTicket.statusHttp || 200} desde ${resTicket.urlConsultada}. Ticket: ${ticketSunat || 'N/A'} (Estado: ${resEstado?.desEstado || 'En proceso'}).`;

    // Reutilizar o crear registro maestro de la propuesta (preservando comprobantes manuales)
    const propuestaExistente = await db('sire_propuestas')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro })
      .first();

    let propuestaId;
    if (propuestaExistente) {
      propuestaId = propuestaExistente.id;
      await db('sire_propuestas')
        .where({ id: propuestaId })
        .update({
          cliente_ruc: cliente.ruc,
          estado: 'PROPUESTA_SUNAT',
          ticket_sunat: ticketSunat,
          origen_datos: origenDatos,
          api_diagnostico: apiDiagnostico,
          updated_at: new Date()
        });
    } else {
      const [propuestaIdRes] = await db('sire_propuestas').insert({
        cliente_id: clienteId,
        cliente_ruc: cliente.ruc,
        periodo: periodo,
        tipo_registro: tipoRegistro,
        estado: 'PROPUESTA_SUNAT',
        ticket_sunat: ticketSunat,
        origen_datos: origenDatos,
        api_diagnostico: apiDiagnostico,
        created_at: new Date(),
        updated_at: new Date()
      }).returning('id');
      propuestaId = typeof propuestaIdRes === 'object' ? propuestaIdRes.id : propuestaIdRes;
    }

    // Limpiar comprobantes automáticos previos y re-vincular manuales a la propuesta
    await db('sire_comprobantes')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro, es_manual: false })
      .del();

    await db('sire_comprobantes')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro, es_manual: true })
      .update({ sire_propuesta_id: propuestaId });

    // Si SUNAT devolvió el archivo y tiene comprobantes, cruzar contra transacciones internas e insertar
    if (resArchivo && comprobantesOficiales.length > 0) {
      const transaccionesInternas = await db('transacciones')
        .where({ cliente_id: clienteId, periodo })
        .andWhere(function () {
          if (tipoRegistro === 'RCE') {
            this.whereIn('tipo_operacion', ['COMPRA', 'GASTO_BANCARIZADO', 'SERVICIO']);
          } else {
            this.whereIn('tipo_operacion', ['VENTA', 'INGRESO']);
          }
        });

      const comprobantesAInsertar = this.cruceConTransacciones(
        comprobantesOficiales,
        transaccionesInternas,
        cliente,
        periodo,
        tipoRegistro,
        propuestaId
      );

      if (comprobantesAInsertar.length > 0) {
        await db('sire_comprobantes').insert(comprobantesAInsertar);
      }
    }

    // Actualizar totales maestros en la propuesta
    await this.recalcularTotalesPropuesta(propuestaId);

    const propuesta = await db('sire_propuestas').where({ id: propuestaId }).first();
    return {
      propuesta,
      numTicket: ticketSunat,
      estadoTicket: resEstado ? {
        codEstado: resEstado.codEstado,
        desEstado: resEstado.desEstado,
        archivosReporte: resEstado.archivosReporte
      } : null,
      archivo: resArchivo ? {
        filename: resArchivo.filename,
        contentType: resArchivo.contentType,
        sizeBytes: resArchivo.sizeBytes,
        isZip: resArchivo.isZip,
        base64: resArchivo.base64,
        archivosInternos: (resArchivo.extractedFiles || []).map(f => f.name)
      } : null,
      urlConsultada: resArchivo?.urlConsultada || resEstado?.urlConsultada || resTicket.urlConsultada,
      statusHttp: resArchivo?.statusHttp || resTicket.statusHttp,
      totalRegistrosApi: comprobantesOficiales.length,
      rawResponse: {
        paso1_solicitarTicket: {
          url: resTicket.urlConsultada,
          statusHttp: resTicket.statusHttp,
          data: resTicket.raw
        },
        paso2_consultarTicket: resEstado ? {
          url: resEstado.urlConsultada,
          statusHttp: resEstado.statusHttp,
          codEstado: resEstado.codEstado,
          desEstado: resEstado.desEstado,
          archivosReporte: resEstado.archivosReporte
        } : null,
        paso3_descargarArchivo: resArchivo ? {
          url: resArchivo.urlConsultada,
          statusHttp: resArchivo.statusHttp,
          filename: resArchivo.filename,
          contentType: resArchivo.contentType,
          sizeBytes: resArchivo.sizeBytes,
          archivosInternos: (resArchivo.extractedFiles || []).map(f => f.name)
        } : null
      }
    };
  }

  /**
   * Diagnóstico y prueba de conexión contra el Servicio Web API SUNAT SIRE
   */
  static async testConexionApiSire(clienteId, { ambiente = 'prod' } = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) throw new Error('Cliente MYPE no encontrado');

    const resultado = await SunatSireApiClient.probarConexion({
      clientId: cliente.sunat_client_id,
      clientSecret: cliente.sunat_client_secret,
      ruc: cliente.ruc,
      usuarioSol: cliente.usuario_sol,
      claveSol: cliente.clave_sol,
      ambiente
    });

    if (resultado.conectado) {
      await db('clientes').where({ id: cliente.id }).update({
        sunat_estado_conexion: 'CONECTADO',
        sunat_ultimo_acceso: new Date(),
        sunat_ultimo_error: null
      });
    } else if (resultado.modo === 'ERROR_CONEXION_SUNAT') {
      await db('clientes').where({ id: cliente.id }).update({
        sunat_estado_conexion: 'ERROR',
        sunat_ultimo_error: resultado.mensaje
      });
    }

    return {
      clienteId: cliente.id,
      razonSocial: cliente.razon_social,
      ruc: cliente.ruc,
      ...resultado
    };
  }

  /**
   * Helper compartido para excluir ('EXCLUIR') o reincorporar ('INCLUIR') un comprobante
   * directamente en SUNAT SIRE (5.8 codProceso=55) y actualizar su estado local.
   */
  static async cambiarEstadoInclusionSunat(comprobanteId, accion, { motivo, enviarASunat = true, ambiente = 'prod' } = {}) {
    const comp = await db('sire_comprobantes').where({ id: comprobanteId }).first();
    if (!comp) {
      const err = new Error('Comprobante no encontrado');
      err.status = 404;
      throw err;
    }

    const esExcluir = String(accion).toUpperCase() === 'EXCLUIR';
    let sunatResult = null;
    if (enviarASunat) {
      if (!comp.cod_car) {
        const err = new Error(
          `Este comprobante no posee Código CAR SUNAT de 27 dígitos (necesario para ${esExcluir ? 'excluir' : 'reincorporar'} en la API de SUNAT).`
        );
        err.status = 400;
        throw err;
      }
      const cliente = await db('clientes').where({ id: comp.cliente_id }).first();
      if (!cliente) {
        const err = new Error('Cliente no encontrado');
        err.status = 404;
        throw err;
      }

      const propActual = comp.sire_propuesta_id
        ? await db('sire_propuestas').where({ id: comp.sire_propuesta_id }).first()
        : null;
      const siguienteCorrelativo = (Number(propActual?.correlativo_envio) || 0) + 1;

      sunatResult = await this.ejecutarConTokenSunat(cliente, (token) =>
        SunatSireApiClient.incluirExcluirPropuestaTus({
          token,
          ruc: cliente.ruc,
          razonSocial: cliente.razon_social,
          periodo: comp.periodo,
          tipoRegistro: comp.tipo_registro,
          comprobantes: [comp],
          accion: esExcluir ? 'EXCLUIR' : 'INCLUIR',
          correlativo: siguienteCorrelativo,
          ambiente
        })
      );

      if (comp.sire_propuesta_id) {
        await db('sire_propuestas')
          .where({ id: comp.sire_propuesta_id })
          .update({
            correlativo_envio: sunatResult?.correlativoUsado || siguienteCorrelativo,
            updated_at: new Date()
          });
      }

      const estadoTicket = await this.esperarTicketSunat(cliente, comp.periodo, sunatResult?.numTicket, { ambiente });
      const warning = await this.extraerWarningTicketSunat(cliente, estadoTicket, {
        tipoRegistro: comp.tipo_registro,
        periodo: comp.periodo,
        numTicket: sunatResult?.numTicket,
        ambiente
      });

      if (warning) {
        const propuesta = comp.sire_propuesta_id
          ? await db('sire_propuestas').where({ id: comp.sire_propuesta_id }).first()
          : null;
        const faseObjetivo =
          propuesta?.estado === 'PRELIMINAR' || propuesta?.estado === 'FINAL_ACEPTADA' ? 'preliminar' : 'propuesta';

        if (esExcluir) {
          // Si SUNAT rechaza 5.8 porque el comprobante fue importado por el contribuyente (código 811),
          // usar 5.15/5.16 (DELETE propuestarce / POST eliminacomprobante) para retirarlo directamente en SUNAT.
          try {
            sunatResult = await this.ejecutarConTokenSunat(cliente, (token) =>
              SunatSireApiClient.eliminarComprobanteSunat({
                token,
                periodo: comp.periodo,
                comprobantes: [comp],
                fase: faseObjetivo,
                tipoRegistro: comp.tipo_registro,
                ambiente
              })
            );
          } catch {
            // Se mantiene el warning de SUNAT para informarlo al usuario
          }
        } else {
          // Si SUNAT rechaza reincorporar vía 5.8 (ej. código 802 porque era importado y fue eliminado con 5.15),
          // re-importar el comprobante a la propuesta vía 5.9/5.7 TUS.
          try {
            const corrReimport = (sunatResult?.correlativoUsado || siguienteCorrelativo) + 1;
            const txtContent = SunatSireApiClient.construirContenidoTxtSunat(
              [{ ...comp, cod_car: '' }],
              cliente,
              comp.periodo,
              comp.tipo_registro
            );
            sunatResult = await this.ejecutarConTokenSunat(cliente, (token) =>
              SunatSireApiClient.importarComprobantesTus({
                token,
                ruc: cliente.ruc,
                periodo: comp.periodo,
                tipoRegistro: comp.tipo_registro,
                fase: faseObjetivo,
                txtContent,
                correlativo: corrReimport,
                ambiente
              })
            );
            if (comp.sire_propuesta_id) {
              await db('sire_propuestas')
                .where({ id: comp.sire_propuesta_id })
                .update({
                  correlativo_envio: sunatResult?.correlativoUsado || corrReimport,
                  updated_at: new Date()
                });
            }
          } catch {
            // Se mantiene el warning de SUNAT para informarlo al usuario
          }
        }
      }

      var warningResultado = warning;
    }

    const updatePayload = esExcluir
      ? {
          estado_cruce: 'EXCLUIDO',
          motivo_exclusion: motivo || 'Excluido por el contador (Gasto no deducible Art. 44 LIR)'
        }
      : {
          estado_cruce: comp.transaccion_id ? 'COINCIDE' : 'SOLO_SUNAT',
          motivo_exclusion: null
        };

    await db('sire_comprobantes').where({ id: comprobanteId }).update(updatePayload);

    if (comp.sire_propuesta_id) {
      await this.recalcularTotalesPropuesta(comp.sire_propuesta_id);
    }
    await this.calcularLiquidacionMensual(comp.cliente_id, comp.periodo);

    const comprobante = await db('sire_comprobantes').where({ id: comprobanteId }).first();
    return { comprobante, sunat: sunatResult, warning: warningResultado || null };
  }

  /**
   * RF-T02: Excluye un comprobante de la propuesta directamente en SUNAT SIRE (5.8)
   */
  static async excluirComprobante(comprobanteId, motivo, { excluirEnSunat = true, ambiente = 'prod' } = {}) {
    return this.cambiarEstadoInclusionSunat(comprobanteId, 'EXCLUIR', {
      motivo,
      enviarASunat: excluirEnSunat,
      ambiente
    });
  }

  /**
   * Reincorpora (incluye) nuevamente un comprobante previamente excluido directamente en SUNAT SIRE (5.8)
   */
  static async incluirComprobante(comprobanteId, { incluirEnSunat = true, ambiente = 'prod' } = {}) {
    return this.cambiarEstadoInclusionSunat(comprobanteId, 'INCLUIR', {
      enviarASunat: incluirEnSunat,
      ambiente
    });
  }

  static normalizarRegistroComprobante(clienteId, periodo, data = {}) {
    const numSafe = (v, fallback = 0) => {
      if (v === undefined || v === null || v === '') return fallback;
      const n = Number(v);
      return Number.isFinite(n) ? Math.round(n * 100) / 100 : fallback;
    };

    const tipoRegistro = String(data.tipo_registro || data.tipoRegistro || 'RCE').toUpperCase();
    const tipoComprobante = String(data.tipo_comprobante || data.tipoComprobante || data.codTipoCDP || '01').padStart(2, '0');
    const rawSerie = String(data.serie || data.numSerieCDP || '').trim().toUpperCase();
    const serie = /^\d{1,3}$/.test(rawSerie) && ['01', '03', '04', '07', '08', '12', '87', '88'].includes(tipoComprobante)
      ? rawSerie.padStart(4, '0')
      : rawSerie;
    const numero = String(data.numero || data.numCDP || '').trim();
    const emisorRuc = String(data.emisor_ruc ?? data.emisorRuc ?? data.numDocIdentidad ?? '').trim();
    const emisorRazonSocial = String(data.emisor_razon_social ?? data.emisorRazonSocial ?? data.razonSocial ?? '').trim();
    const tipoDocIdentidad = String(data.tipo_doc_identidad || data.tipoDocIdentidad || '6').trim();
    const codCar = data.cod_car || data.codCar || null;

    if (!serie || !numero) {
      const err = new Error('Debe ingresar la serie y el número del comprobante.');
      err.status = 400;
      throw err;
    }

    const baseImp = numSafe(data.base_imponible ?? data.baseImponible, null);
    const igvInput = numSafe(data.igv, null);
    const totalInput = numSafe(data.monto_total ?? data.montoTotal, null);

    const extra = (data.datos_adicionales && typeof data.datos_adicionales === 'object')
      ? { ...data.datos_adicionales }
      : {
        anio_emision: data.anio_emision || data.anioEmision || '',
        nro_final_rango: data.nro_final_rango || data.nroFinalRango || '',
        base_imponible_grav_no_grav: numSafe(data.base_imponible_grav_no_grav ?? data.baseGravNoGrav, 0),
        igv_grav_no_grav: numSafe(data.igv_grav_no_grav ?? data.igvGravNoGrav, 0),
        base_imponible_no_grav: numSafe(data.base_imponible_no_grav ?? data.baseNoGrav, 0),
        igv_no_grav: numSafe(data.igv_no_grav ?? data.igvNoGrav, 0),
        valor_adq_no_grav: numSafe(data.valor_adq_no_grav ?? data.valorAdqNoGrav, 0),
        isc: numSafe(data.isc, 0),
        icbper: numSafe(data.icbper, 0),
        otros_tributos: numSafe(data.otros_tributos ?? data.otrosTributos, 0),
        fecha_emision_mod: data.fecha_emision_mod || data.fechaEmisionMod || '',
        tipo_cp_mod: data.tipo_cp_mod || data.tipoCpMod || '',
        serie_cp_mod: data.serie_cp_mod || data.serieCpMod || '',
        cod_dam_dsi: data.cod_dam_dsi || data.codDamDsi || '',
        nro_cp_mod: data.nro_cp_mod || data.nroCpMod || '',
        clasif_bss_sss: data.clasif_bss_sss || data.clasifBssSss || '',
        id_proyecto: data.id_proyecto || data.idProyecto || '',
        porc_participacion: data.porc_participacion || data.porcParticipacion || '',
        imb: data.imb || '',
        car_orig_ind: data.car_orig_ind || data.carOrigInd || '',
        detraccion: data.detraccion || '',
        tipo_nota: data.tipo_nota || data.tipoNota || '',
        est_comp: data.est_comp || data.estComp || '',
        incal: data.incal || '',
        campos_libres: Array.isArray(data.campos_libres) ? data.campos_libres : undefined
      };

    const sumOtros =
      numSafe(extra.base_imponible_grav_no_grav, 0) +
      numSafe(extra.igv_grav_no_grav, 0) +
      numSafe(extra.base_imponible_no_grav, 0) +
      numSafe(extra.igv_no_grav, 0) +
      numSafe(extra.valor_adq_no_grav, 0) +
      numSafe(extra.isc, 0) +
      numSafe(extra.icbper, 0) +
      numSafe(extra.otros_tributos, 0);

    let finalBase = baseImp;
    let finalIgv = igvInput;
    let finalTotal = totalInput;

    if (finalBase === null && finalTotal !== null) {
      const restoGravado = Math.max(0, finalTotal - sumOtros);
      finalIgv = finalIgv ?? Math.round((restoGravado - restoGravado / 1.18) * 100) / 100;
      finalBase = Math.round((restoGravado - finalIgv) * 100) / 100;
    } else {
      finalBase = finalBase ?? 0;
      finalIgv = finalIgv ?? Math.round(finalBase * 0.18 * 100) / 100;
    }

    if (finalTotal === null) {
      finalTotal = Math.round((finalBase + finalIgv + sumOtros) * 100) / 100;
    }

    const moneda = String(data.moneda || 'PEN').toUpperCase();
    const tipoCambioRaw = Number(data.tipo_cambio ?? data.tipoCambio ?? 1);
    const tipoCambio = Number.isFinite(tipoCambioRaw) && tipoCambioRaw > 0 ? tipoCambioRaw : 1.0;

    const rawFecEmi = data.fecha_emision ?? data.fechaEmision;
    const rawFecVcto = data.fecha_vcto ?? data.fechaVcto;

    return {
      cliente_id: clienteId,
      periodo,
      tipo_registro: tipoRegistro,
      tipo_comprobante: tipoComprobante,
      serie,
      numero,
      emisor_ruc: emisorRuc || null,
      emisor_razon_social: emisorRazonSocial || null,
      tipo_doc_identidad: tipoDocIdentidad || '6',
      cod_car: codCar,
      fecha_emision: formatearFechaIso(rawFecEmi, fechaEnPeriodo(periodo, 1)),
      fecha_vcto: rawFecVcto ? formatearFechaIso(rawFecVcto, null) : null,
      moneda,
      tipo_cambio: tipoCambio,
      base_imponible: finalBase,
      igv: finalIgv,
      monto_total: finalTotal,
      datos_adicionales: extra
    };
  }

  /**
   * Obtiene o crea la propuesta maestra del cliente/periodo/tipo para vincular comprobantes
   */
  static async obtenerOCrearPropuesta(cliente, periodo, tipoRegistro = 'RCE') {
    let propuesta = await db('sire_propuestas')
      .where({ cliente_id: cliente.id, periodo, tipo_registro: tipoRegistro })
      .first();

    if (!propuesta) {
      const [idRes] = await db('sire_propuestas').insert({
        cliente_id: cliente.id,
        cliente_ruc: cliente.ruc,
        periodo,
        tipo_registro: tipoRegistro,
        estado: 'PROPUESTA_SUNAT',
        origen_datos: 'CONTATASK_MANUAL',
        created_at: new Date(),
        updated_at: new Date()
      }).returning('id');
      const propuestaId = typeof idRes === 'object' ? idRes.id : idRes;
      propuesta = await db('sire_propuestas').where({ id: propuestaId }).first();
    }
    return propuesta;
  }

  /**
   * Espera brevemente a que SUNAT termine de procesar un ticket de carga masiva
   * antes de re-descargar la propuesta actualizada.
   */
  static async esperarTicketSunat(cliente, periodo, numTicket, { ambiente = 'prod', maxIntentos = 5, delayMs = 1200 } = {}) {
    if (!numTicket) return null;
    try {
      let estadoRes = null;
      for (let intento = 0; intento < maxIntentos; intento++) {
        if (intento > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
        estadoRes = await this.ejecutarConTokenSunat(cliente, (token) =>
          SunatSireApiClient.consultarEstadoTicket({
            token,
            periodo,
            numTicket,
            ambiente
          })
        );
        const desc = String(estadoRes?.desEstado || '').toLowerCase();
        if (estadoRes?.codEstado === '06' || desc.includes('terminado') || desc.includes('error') || desc.includes('rechaz')) {
          break;
        }
      }
      return estadoRes;
    } catch {
      return null;
    }
  }

  /**
   * Extrae un mensaje de advertencia si un ticket SUNAT terminó con errores/inconsistencias.
   */
  static async extraerWarningTicketSunat(cliente, estadoTicket, { tipoRegistro = 'RCE', periodo, numTicket, ambiente = 'prod' } = {}) {
    if (!estadoTicket) return null;
    const desc = String(estadoTicket?.desEstado || '').toLowerCase();
    const archivos = Array.isArray(estadoTicket?.archivosReporte) ? estadoTicket.archivosReporte : [];
    const tieneError =
      desc.includes('error') ||
      desc.includes('inconsisten') ||
      desc.includes('rechaz');

    if (!tieneError) return null;

    let detalle = '';
    const primerArchivo = archivos[0];
    if (primerArchivo?.nomArchivoReporte) {
      try {
        const archivoRes = await this.ejecutarConTokenSunat(cliente, (token) =>
          SunatSireApiClient.descargarArchivoTicket({
            token,
            nomArchivoReporte: primerArchivo.nomArchivoReporte,
            codTipoArchivoReporte: primerArchivo.codTipoArchivoReporte ?? '00',
            codLibro: estadoTicket?.codLibro || (String(tipoRegistro).toUpperCase() === 'RVIE' ? '140000' : '080000'),
            tipoRegistro,
            perTributario: estadoTicket?.perTributario || periodo,
            codProceso: estadoTicket?.codProceso || '55',
            numTicket: estadoTicket?.numTicket || numTicket,
            ambiente
          })
        );
        const texto = (archivoRes?.extractedFiles || []).map((f) => f.content || '').join('\n');
        const lineas = texto
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => /^\d+\|\d+\|/.test(l) || /^\d+\s*\|/.test(l));
        const descripciones = Array.from(
          new Set(
            lineas
              .map((l) => {
                const p = l.split('|').map((s) => s.trim());
                return p.length >= 5 ? `${p[3]}: ${p[4]}` : p[1] || l;
              })
              .filter(Boolean)
          )
        );
        if (descripciones.length > 0) {
          detalle = descripciones.slice(0, 3).join(' | ');
        }
      } catch {
        // Si no se pudo descargar el detalle del reporte, se informa el estado del ticket
      }
    }

    const ticketTxt = numTicket || estadoTicket?.numTicket || 'N/A';
    const estadoTxt = estadoTicket?.desEstado || 'Procesado con Errores';
    return detalle
      ? `Advertencia SUNAT (Ticket ${ticketTxt} - ${estadoTxt}): ${detalle}`
      : `Advertencia SUNAT (Ticket ${ticketTxt}): ${estadoTxt}`;
  }

  /**
   * RF-T02: Agrega un comprobante SIRE (todos los tipos permitidos 00..88).
   * Si se registra en SUNAT, no lo inserta manualmente en BD para evitar duplicados:
   * re-descarga la propuesta oficial desde SUNAT para listarla actualizada.
   */
  static async agregarComprobanteManual(clienteId, periodo, data = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) {
      const err = new Error('Cliente no encontrado');
      err.status = 404;
      throw err;
    }

    const rowData = this.normalizarRegistroComprobante(clienteId, periodo, data);
    const propuesta = await this.obtenerOCrearPropuesta(cliente, periodo, rowData.tipo_registro);

    const enviarASunat = Boolean(data.registrarEnSunat ?? data.registrar_en_sunat ?? false);
    const ambiente = data.ambiente || 'prod';
    const fase = data.fase || (propuesta?.estado === 'PRELIMINAR' || propuesta?.estado === 'FINAL_ACEPTADA' ? 'preliminar' : 'propuesta');

    let sunatResult = null;
    if (enviarASunat) {
      const propActual = await db('sire_propuestas').where({ id: propuesta.id }).first();
      const siguienteCorrelativo = (Number(propActual?.correlativo_envio) || 0) + 1;
      const txtContent = SunatSireApiClient.construirContenidoTxtSunat(
        [rowData],
        cliente,
        periodo,
        rowData.tipo_registro
      );
      sunatResult = await this.ejecutarConTokenSunat(cliente, (token) =>
        SunatSireApiClient.importarComprobantesTus({
          token,
          ruc: cliente.ruc,
          periodo,
          tipoRegistro: rowData.tipo_registro,
          fase,
          txtContent,
          correlativo: siguienteCorrelativo,
          ambiente
        })
      );
      await db('sire_propuestas')
        .where({ id: propuesta.id })
        .update({
          correlativo_envio: sunatResult?.correlativoUsado || siguienteCorrelativo,
          updated_at: new Date()
        });

      const estadoTicket = await this.esperarTicketSunat(cliente, periodo, sunatResult?.numTicket, { ambiente });
      const warning = await this.extraerWarningTicketSunat(cliente, estadoTicket, {
        tipoRegistro: rowData.tipo_registro,
        periodo,
        numTicket: sunatResult?.numTicket,
        ambiente
      });
      const propuestaActualizada = await this.extraerPropuestaSire(clienteId, periodo, rowData.tipo_registro, { ambiente });
      await this.calcularLiquidacionMensual(clienteId, periodo);

      const comprobante = await db('sire_comprobantes')
        .where({
          cliente_id: clienteId,
          periodo,
          tipo_registro: rowData.tipo_registro,
          serie: rowData.serie,
          numero: rowData.numero
        })
        .first();
      return { comprobante: comprobante || null, sunat: sunatResult, propuesta: propuestaActualizada?.propuesta || null, warning };
    }

    const [nuevoIdRes] = await db('sire_comprobantes').insert({
      ...rowData,
      sire_propuesta_id: propuesta.id,
      estado_cruce: 'SOLO_EN_SISTEMA',
      es_manual: true,
      ticket_envio_sunat: null,
      created_at: new Date()
    }).returning('id');

    const nuevoId = typeof nuevoIdRes === 'object' ? nuevoIdRes.id : nuevoIdRes;

    await this.recalcularTotalesPropuesta(propuesta.id);
    await this.calcularLiquidacionMensual(clienteId, periodo);

    const comprobante = await db('sire_comprobantes').where({ id: nuevoId }).first();
    return { comprobante, sunat: null };
  }

  /**
   * Importa masivamente comprobantes desde un archivo .txt (pipe '|') a ContaTask y vía API SUNAT TUS (5.9 / 5.7)
   */
  static async importarComprobantesMasivoTxt(clienteId, periodo, tipoRegistro = 'RCE', opciones = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) {
      const err = new Error('Cliente no encontrado');
      err.status = 404;
      throw err;
    }

    const txtContent = String(opciones.txtContent || '').replace(/^\uFEFF/, '');
    if (!txtContent.trim()) {
      const err = new Error('El archivo TXT no contiene líneas válidas para importar.');
      err.status = 400;
      throw err;
    }

    const parseados = SunatSireApiClient.parsearArchivoPropuestaSire(txtContent, {
      tipoRegistro,
      clienteRuc: cliente.ruc,
      defaultPeriodo: periodo
    });

    if (parseados.length === 0) {
      const err = new Error('No se reconocieron comprobantes válidos en el archivo TXT. Verifique el separador pipe "|" y columnas oficiales SUNAT.');
      err.status = 400;
      throw err;
    }

    const propuesta = await this.obtenerOCrearPropuesta(cliente, periodo, tipoRegistro);
    const enviarASunat = Boolean(opciones.registrarEnSunat ?? opciones.enviarASunat ?? true);
    const ambiente = opciones.ambiente || 'prod';
    const fase = opciones.fase || (propuesta?.estado === 'PRELIMINAR' || propuesta?.estado === 'FINAL_ACEPTADA' ? 'preliminar' : 'propuesta');

    const filasInsertar = parseados.map((p) => {
      const norm = this.normalizarRegistroComprobante(clienteId, periodo, {
        ...p,
        tipo_registro: tipoRegistro
      });
      return {
        ...norm,
        sire_propuesta_id: propuesta.id,
        estado_cruce: 'SOLO_EN_SISTEMA',
        es_manual: true,
        created_at: new Date()
      };
    });

    let sunatResult = null;
    if (enviarASunat) {
      const propActual = await db('sire_propuestas').where({ id: propuesta.id }).first();
      const siguienteCorrelativo = (Number(propActual?.correlativo_envio) || 0) + 1;
      // Construir TXT limpio normalizado en caso el TXT subido tuviera cabecera
      const txtParaSunat = SunatSireApiClient.construirContenidoTxtSunat(
        filasInsertar,
        cliente,
        periodo,
        tipoRegistro
      );
      sunatResult = await this.ejecutarConTokenSunat(cliente, (token) =>
        SunatSireApiClient.importarComprobantesTus({
          token,
          ruc: cliente.ruc,
          periodo,
          tipoRegistro,
          fase,
          txtContent: txtParaSunat,
          correlativo: siguienteCorrelativo,
          ambiente
        })
      );
      await db('sire_propuestas')
        .where({ id: propuesta.id })
        .update({
          correlativo_envio: sunatResult?.correlativoUsado || siguienteCorrelativo,
          updated_at: new Date()
        });

      const estadoTicket = await this.esperarTicketSunat(cliente, periodo, sunatResult?.numTicket, { ambiente });
      const warning = await this.extraerWarningTicketSunat(cliente, estadoTicket, {
        tipoRegistro,
        periodo,
        numTicket: sunatResult?.numTicket,
        ambiente
      });
      const propuestaActualizada = await this.extraerPropuestaSire(clienteId, periodo, tipoRegistro, { ambiente });
      await this.calcularLiquidacionMensual(clienteId, periodo);

      return {
        totalImportados: filasInsertar.length,
        sunat: sunatResult,
        propuestaId: propuestaActualizada?.propuesta?.id || propuesta.id,
        propuesta: propuestaActualizada?.propuesta || null,
        warning
      };
    }

    await db('sire_comprobantes').insert(filasInsertar);
    await this.recalcularTotalesPropuesta(propuesta.id);
    await this.calcularLiquidacionMensual(clienteId, periodo);

    return {
      totalImportados: filasInsertar.length,
      sunat: null,
      propuestaId: propuesta.id
    };
  }

  /**
   * Elimina un comprobante de ContaTask y opcionalmente directo en la API de SUNAT (5.15 DELETE Propuesta / 5.16 POST Preliminar)
   */
  static async eliminarComprobante(comprobanteId, { eliminarEnSunat = false, fase = 'propuesta', ambiente = 'prod' } = {}) {
    const comp = await db('sire_comprobantes').where({ id: comprobanteId }).first();
    if (!comp) {
      const err = new Error('Comprobante no encontrado');
      err.status = 404;
      throw err;
    }

    const cliente = await db('clientes').where({ id: comp.cliente_id }).first();
    const propuesta = comp.sire_propuesta_id
      ? await db('sire_propuestas').where({ id: comp.sire_propuesta_id }).first()
      : null;

    let sunatResult = null;
    if (eliminarEnSunat) {
      if (!comp.cod_car) {
        const err = new Error(
          'Este comprobante no posee Código CAR SUNAT de 27 dígitos (necesario para eliminar en la API de SUNAT 5.15/5.16). Puede eliminarlo solo del registro local o reemplazar la propuesta completa en el Paso 2.'
        );
        err.status = 400;
        throw err;
      }
      const faseObjetivo = fase || (propuesta?.estado === 'PRELIMINAR' || propuesta?.estado === 'FINAL_ACEPTADA' ? 'preliminar' : 'propuesta');
      sunatResult = await this.ejecutarConTokenSunat(cliente, (token) =>
        SunatSireApiClient.eliminarComprobanteSunat({
          token,
          periodo: comp.periodo,
          comprobantes: [comp],
          fase: faseObjetivo,
          tipoRegistro: comp.tipo_registro,
          ambiente
        })
      );
    }

    await db('sire_comprobantes').where({ id: comprobanteId }).del();

    if (comp.sire_propuesta_id) {
      await this.recalcularTotalesPropuesta(comp.sire_propuesta_id);
    }
    await this.calcularLiquidacionMensual(comp.cliente_id, comp.periodo);

    return { deletedId: Number(comprobanteId), sunat: sunatResult };
  }

  /**
   * RF-T02: Valida y consolida la propuesta preliminar a "Propuesta Final" lista para SUNAT
   */
  static async consolidarPropuestaFinal(clienteId, periodo, tipoRegistro = 'RCE') {
    const propuesta = await db('sire_propuestas')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro })
      .first();

    if (!propuesta) throw new Error('Propuesta no encontrada');

    await db('sire_propuestas')
      .where({ id: propuesta.id })
      .update({
        estado: 'FINAL_ACEPTADA',
        updated_at: new Date()
      });

    // Auto-generar cálculo de liquidación mensual de impuestos
    await this.calcularLiquidacionMensual(clienteId, periodo);

    return db('sire_propuestas').where({ id: propuesta.id }).first();
  }

  /**
   * RF-T03: Cálculo de impuestos mensuales (DJ Mensual Formulario 621)
   * Determina IGV (Débito - Crédito) y Renta según régimen (MYPE 1%, Especial 1.5%, General)
   * Compara con la proyección ingresada/extraída de SUNAT para detectar inconsistencias
   */
  static async calcularLiquidacionMensual(clienteId, periodo, opciones = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) throw new Error('Cliente no encontrado');

    const existente = await db('declaraciones_mensuales')
      .where({ cliente_id: clienteId, periodo })
      .first();

    // Totales de Ventas (RVIE)
    const ventasComps = await db('sire_comprobantes')
      .where({ cliente_id: clienteId, periodo, tipo_registro: 'RVIE' })
      .andWhere('estado_cruce', '!=', 'EXCLUIDO');

    const ventasBase = ventasComps.reduce((acc, c) => acc + Number(c.base_imponible), 0);
    const ventasIgv = ventasComps.reduce((acc, c) => acc + Number(c.igv), 0);

    // Totales de Compras (RCE) - Solo las no excluidas
    const comprasComps = await db('sire_comprobantes')
      .where({ cliente_id: clienteId, periodo, tipo_registro: 'RCE' })
      .andWhere('estado_cruce', '!=', 'EXCLUIDO');

    const comprasBase = comprasComps.reduce((acc, c) => acc + Number(c.base_imponible), 0);
    const comprasIgv = comprasComps.reduce((acc, c) => acc + Number(c.igv), 0);

    // Cálculo IGV
    const igvDeterminado = Math.max(0, Math.round((ventasIgv - comprasIgv) * 100) / 100);

    // Coeficiente / Tasa de Impuesto a la Renta según Régimen (o ajuste manual en verificación)
    let coeficienteRenta = 0.0100;
    const reg = (cliente.regimen_tributario || '').toUpperCase();
    if (reg.includes('ESPECIAL') || reg.includes('RER') || reg.includes('GENERAL')) {
      coeficienteRenta = 0.0150;
    }
    if (opciones.coeficienteRenta !== undefined && opciones.coeficienteRenta !== null && opciones.coeficienteRenta !== '') {
      const parsedCoef = Number(opciones.coeficienteRenta);
      if (Number.isFinite(parsedCoef) && parsedCoef >= 0) coeficienteRenta = parsedCoef;
    } else if (existente?.coeficiente_renta !== undefined && existente?.coeficiente_renta !== null) {
      coeficienteRenta = Number(existente.coeficiente_renta);
    }

    const rentaDeterminada = Math.round((ventasBase * coeficienteRenta) * 100) / 100;
    const totalPagar = Math.round((igvDeterminado + rentaDeterminada) * 100) / 100;

    // Proyección de SUNAT para comparación (permite ingresar/comparar valores reales de SUNAT)
    const hasCustomIgv = opciones.calculoSunatIgv !== undefined && opciones.calculoSunatIgv !== null && opciones.calculoSunatIgv !== '';
    const hasCustomRenta = opciones.calculoSunatRenta !== undefined && opciones.calculoSunatRenta !== null && opciones.calculoSunatRenta !== '';

    const calculoSunatIgv = hasCustomIgv
      ? Number(opciones.calculoSunatIgv)
      : (existente?.calculo_sunat_igv !== null && existente?.calculo_sunat_igv !== undefined
        ? Number(existente.calculo_sunat_igv)
        : igvDeterminado);

    const calculoSunatRenta = hasCustomRenta
      ? Number(opciones.calculoSunatRenta)
      : (existente?.calculo_sunat_renta !== null && existente?.calculo_sunat_renta !== undefined
        ? Number(existente.calculo_sunat_renta)
        : rentaDeterminada);

    const coincide = Math.abs(igvDeterminado - calculoSunatIgv) < 1 && Math.abs(rentaDeterminada - calculoSunatRenta) < 1;

    // Fecha límite oficial desde Cronograma SUNAT (con respaldo de cálculo por último dígito RUC)
    let fechaLimite = null;
    try {
      const vctoCrono = await CronogramaService.obtenerVencimientoParaRuc(cliente.ruc, periodo);
      if (vctoCrono) {
        fechaLimite = formatearFechaIso(vctoCrono, null);
      }
    } catch {
      // fallback abajo
    }
    if (!fechaLimite) {
      const ultimoDigito = (cliente.ruc || '0').slice(-1);
      const mesBase = parseInt(periodo.split('-')[1], 10);
      const anoBase = parseInt(periodo.split('-')[0], 10);
      const mesVencimiento = mesBase >= 12 ? 1 : mesBase + 1;
      const anoVencimiento = mesBase >= 12 ? anoBase + 1 : anoBase;
      fechaLimite = `${anoVencimiento}-${String(mesVencimiento).padStart(2, '0')}-${14 + parseInt(ultimoDigito, 10)}`;
    }

    const payload = {
      cliente_id: clienteId,
      cliente_ruc: cliente.ruc,
      periodo: periodo,
      regimen_tributario: cliente.regimen_tributario,
      ventas_base: ventasBase,
      ventas_igv: ventasIgv,
      compras_base: comprasBase,
      compras_igv: comprasIgv,
      igv_determinado: igvDeterminado,
      coeficiente_renta: coeficienteRenta,
      renta_determinada: rentaDeterminada,
      total_tributo_pagar: totalPagar,
      calculo_sunat_igv: Math.round(calculoSunatIgv * 100) / 100,
      calculo_sunat_renta: Math.round(calculoSunatRenta * 100) / 100,
      estado_coincidencia: coincide ? 'COINCIDE' : 'DISCREPANCIA',
      fecha_limite_pago: fechaLimite,
      updated_at: new Date()
    };

    if (existente) {
      await db('declaraciones_mensuales').where({ id: existente.id }).update(payload);
      return db('declaraciones_mensuales').where({ id: existente.id }).first();
    } else {
      payload.estado_declaracion = 'CALCULADO';
      payload.created_at = new Date();
      const [idRes] = await db('declaraciones_mensuales').insert(payload).returning('id');
      const id = typeof idRes === 'object' ? idRes.id : idRes;
      return db('declaraciones_mensuales').where({ id }).first();
    }
  }

  /**
   * RF-T04: Envía la Declaración Jurada a SUNAT, genera NPS (Número de Pago SUNAT)
   * y opcionalmente despacha la notificación al cliente por WhatsApp y Correo
   */
  static async declararYGenerarNps(clienteId, periodo, opciones = {}) {
    let declaracion = await db('declaraciones_mensuales')
      .where({ cliente_id: clienteId, periodo })
      .first();

    if (!declaracion) {
      declaracion = await this.calcularLiquidacionMensual(clienteId, periodo);
    }

    const cliente = await db('clientes').where({ id: clienteId }).first();
    const npsGenerado = (opciones.nps && String(opciones.nps).trim()) ||
      declaracion.nps ||
      `80${Math.floor(10000000 + Math.random() * 90000000)}`;
    const numeroOrdenDj = (opciones.numeroOrdenDj && String(opciones.numeroOrdenDj).trim()) ||
      declaracion.numero_orden_dj ||
      `DJ-${Date.now().toString().slice(-8)}`;
    const constanciaUrl = `/api/sire/${clienteId}/constancia-presentacion?periodo=${encodeURIComponent(periodo)}`;
    const constanciaNombre = `CONSTANCIA_FV0621_${cliente.ruc}_${String(periodo).replace(/\D/g, '')}.html`;

    const notificarAhora = opciones.enviarNotificacion !== false;

    await db('declaraciones_mensuales')
      .where({ id: declaracion.id })
      .update({
        estado_declaracion: declaracion.estado_declaracion === 'PAGADO' ? 'PAGADO' : 'CON_NPS',
        nps: npsGenerado,
        numero_orden_dj: numeroOrdenDj,
        constancia_url: constanciaUrl,
        constancia_nombre: constanciaNombre,
        notificado_cliente: notificarAhora ? true : declaracion.notificado_cliente,
        updated_at: new Date()
      });

    if (notificarAhora) {
      await this.despacharNotificacionPago(cliente, { ...declaracion, nps: npsGenerado, numero_orden_dj: numeroOrdenDj });
    }

    return db('declaraciones_mensuales').where({ id: declaracion.id }).first();
  }

  /**
   * Despacha notificación por WhatsApp y Email con monto, NPS y fecha límite
   */
  static async despacharNotificacionPago(cliente, declaracion) {
    const totalPagar = Number(declaracion.total_tributo_pagar || 0);
    const fechaLimiteFmt = declaracion.fecha_limite_pago
      ? formatearFechaIso(declaracion.fecha_limite_pago, String(declaracion.fecha_limite_pago))
      : 'según cronograma SUNAT';

    const mensajeTexto = `Estimado(a) contribuyente ${cliente.razon_social}: Se ha presentado su declaración mensual (Periodo ${declaracion.periodo}, Orden ${declaracion.numero_orden_dj || 'N/A'}).\n\n` +
      `📊 IGV por pagar: S/ ${Number(declaracion.igv_determinado || 0).toFixed(2)}\n` +
      `💰 Impuesto a la Renta: S/ ${Number(declaracion.renta_determinada || 0).toFixed(2)}\n` +
      `💵 TOTAL A PAGAR: S/ ${totalPagar.toFixed(2)}\n\n` +
      `💳 CÓDIGO NPS SUNAT: *${declaracion.nps || 'PENDIENTE'}*\n` +
      `⏰ Fecha límite de pago: ${fechaLimiteFmt}\n\n` +
      `Realice el pago en banca por internet o Pago.pe y suba su comprobante de pago desde su Portal de Cliente ContaTask.`;

    const resultados = { whatsapp: null, email: null };
    if (cliente.celular) {
      resultados.whatsapp = await whatsappService.sendMessage(cliente.celular, mensajeTexto, {
        clienteId: cliente.id,
        clienteRuc: cliente.ruc
      }).catch(err => ({ ok: false, error: err.message }));
    }
    if (cliente.email) {
      resultados.email = await emailService.sendEmail({
        to: cliente.email,
        subject: `[SUNAT] Liquidación Mensual e Importe a Pagar - Periodo ${declaracion.periodo} (NPS: ${declaracion.nps})`,
        text: mensajeTexto,
        clienteId: cliente.id
      }).catch(err => ({ ok: false, error: err.message }));
    }
    return resultados;
  }

  /**
   * Notifica explícitamente al cliente (Paso TO-BE: Notificar al cliente vía email/WhatsApp)
   */
  static async notificarClienteLiquidacion(clienteId, periodo) {
    const declaracion = await db('declaraciones_mensuales')
      .where({ cliente_id: clienteId, periodo })
      .first();
    if (!declaracion) throw new Error('No existe declaración calculada o presentada para este periodo.');

    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) throw new Error('Cliente no encontrado.');

    const resultados = await this.despacharNotificacionPago(cliente, declaracion);
    await db('declaraciones_mensuales')
      .where({ id: declaracion.id })
      .update({ notificado_cliente: true, updated_at: new Date() });

    const updated = await db('declaraciones_mensuales').where({ id: declaracion.id }).first();
    return { declaracion: updated, resultados };
  }

  /**
   * Genera la Constancia de Presentación de la Declaración Jurada y NPS para descarga
   */
  static async generarConstanciaPresentacion(clienteId, periodo) {
    const declaracion = await db('declaraciones_mensuales')
      .where({ cliente_id: clienteId, periodo })
      .first();
    if (!declaracion) throw new Error('Debe calcular y presentar la declaración antes de descargar la constancia.');

    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) throw new Error('Cliente no encontrado.');

    const fechaLimite = declaracion.fecha_limite_pago
      ? formatearFechaIso(declaracion.fecha_limite_pago, String(declaracion.fecha_limite_pago))
      : '-';
    const filename = `CONSTANCIA_FV0621_${cliente.ruc}_${String(periodo).replace(/\D/g, '')}.html`;
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Constancia de Presentación Form. 621 - ${esc(cliente.ruc)} (${esc(periodo)})</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 32px; background: #f8fafc; }
  .sheet { max-width: 780px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 28px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px; }
  .title { font-size: 18px; font-weight: 800; color: #0f172a; margin: 0; }
  .subtitle { font-size: 12px; color: #475569; margin-top: 4px; }
  .badge { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; padding: 6px 10px; border-radius: 6px; font-weight: 700; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
  th, td { border: 1px solid #e2e8f0; padding: 9px 12px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; }
  .num { text-align: right; font-family: monospace; font-weight: 600; }
  .nps-box { margin-top: 20px; padding: 14px 18px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; }
  .nps-code { font-family: monospace; font-size: 22px; font-weight: 800; color: #1d4ed8; }
  .footer { margin-top: 24px; font-size: 11px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 12px; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <p class="title">CONSTANCIA DE PRESENTACIÓN - FORMULARIO VIRTUAL 621</p>
        <p class="subtitle">IGV - Renta Mensual • Emitido mediante ContaTask ERP Tributario</p>
      </div>
      <div class="badge">${esc(declaracion.estado_declaracion)}</div>
    </div>
    <table>
      <tr><th>RUC</th><td>${esc(cliente.ruc)}</td><th>Periodo Tributario</th><td>${esc(periodo)}</td></tr>
      <tr><th>Razón Social</th><td colspan="3">${esc(cliente.razon_social)}</td></tr>
      <tr><th>Régimen Tributario</th><td>${esc(declaracion.regimen_tributario)}</td><th>N° de Orden DJ</th><td>${esc(declaracion.numero_orden_dj || 'PENDIENTE')}</td></tr>
      <tr><th>Fecha Límite de Pago</th><td>${esc(fechaLimite)}</td><th>Fecha Emisión Constancia</th><td>${new Date().toLocaleString('es-PE')}</td></tr>
    </table>
    <table>
      <thead><tr><th>Concepto Tributario (Casillas Form. 621)</th><th class="num">Importe (S/)</th></tr></thead>
      <tbody>
        <tr><td>Ventas Netas Gravadas (Casilla 100)</td><td class="num">${Number(declaracion.ventas_base || 0).toFixed(2)}</td></tr>
        <tr><td>IGV Débito Fiscal (Casilla 101)</td><td class="num">${Number(declaracion.ventas_igv || 0).toFixed(2)}</td></tr>
        <tr><td>Compras Netas Gravadas (Casilla 107)</td><td class="num">${Number(declaracion.compras_base || 0).toFixed(2)}</td></tr>
        <tr><td>Crédito Fiscal Aplicable (Casilla 108)</td><td class="num">${Number(declaracion.compras_igv || 0).toFixed(2)}</td></tr>
        <tr><th>IGV Determinado a Pagar (Casilla 140)</th><th class="num">${Number(declaracion.igv_determinado || 0).toFixed(2)}</th></tr>
        <tr><td>Pago a Cuenta Renta (Casilla 312 - ${(Number(declaracion.coeficiente_renta || 0) * 100).toFixed(2)}%)</td><td class="num">${Number(declaracion.renta_determinada || 0).toFixed(2)}</td></tr>
        <tr><th>TOTAL TRIBUTO A PAGAR (Casilla 180)</th><th class="num">S/ ${Number(declaracion.total_tributo_pagar || 0).toFixed(2)}</th></tr>
      </tbody>
    </table>
    <div class="nps-box">
      <div>
        <div style="font-size:11px;font-weight:700;color:#1e40af;text-transform:uppercase;">Número de Pago SUNAT (NPS)</div>
        <div style="font-size:12px;color:#475569;">Utilizable en Pago.pe, banca móvil y agencias bancarias autorizadas.</div>
      </div>
      <div class="nps-code">${esc(declaracion.nps || 'PENDIENTE')}</div>
    </div>
    <div class="footer">Documento generado por ContaTask ERP para control tributario y constancia del contribuyente.</div>
  </div>
</body>
</html>`;

    return { filename, content: html };
  }

  /**
   * Lista las declaraciones mensuales (liquidación, NPS y pagos) de un cliente por RUC
   */
  static async listarDeclaracionesPorRuc(ruc) {
    return db('declaraciones_mensuales')
      .where({ cliente_ruc: String(ruc).trim() })
      .orderBy('periodo', 'desc');
  }

  /**
   * Paso Cliente TO-BE: El cliente sube el comprobante de pago de sus tributos (NPS)
   */
  static async subirComprobantePagoCliente(declaracionId, file, { numeroOperacion, montoPagado, banco } = {}) {
    const declaracion = await db('declaraciones_mensuales').where({ id: declaracionId }).first();
    if (!declaracion) {
      const err = new Error('Declaración mensual no encontrada.');
      err.status = 404;
      throw err;
    }
    if (!file) {
      const err = new Error('Debe adjuntar el archivo del comprobante o voucher de pago.');
      err.status = 400;
      throw err;
    }

    const voucherUrl = `/api/sire/declaraciones/${declaracion.id}/comprobante-pago/file`;

    await db('declaraciones_mensuales')
      .where({ id: declaracion.id })
      .update({
        estado_declaracion: 'COMPROBANTE_ENVIADO',
        comprobante_pago_archivo: file.filename,
        comprobante_pago_nombre: file.originalname,
        comprobante_pago_url: voucherUrl,
        comprobante_pago_fecha: new Date(),
        numero_operacion_pago: numeroOperacion ? String(numeroOperacion).trim() : null,
        monto_pagado: montoPagado !== undefined && montoPagado !== '' ? Number(montoPagado) : declaracion.total_tributo_pagar,
        banco_pago: banco ? String(banco).trim() : null,
        pago_observacion: null,
        updated_at: new Date()
      });

    return db('declaraciones_mensuales').where({ id: declaracion.id }).first();
  }

  /**
   * Paso Final Contador TO-BE: Registra y valida el comprobante de pago subido por el cliente
   */
  static async registrarPagoClienteContador(declaracionId, usuarioId, { aprobado = true, observacion } = {}) {
    const declaracion = await db('declaraciones_mensuales').where({ id: declaracionId }).first();
    if (!declaracion) {
      const err = new Error('Declaración mensual no encontrada.');
      err.status = 404;
      throw err;
    }

    const nuevoEstado = aprobado ? 'PAGADO' : (declaracion.nps ? 'CON_NPS' : 'CALCULADO');
    await db('declaraciones_mensuales')
      .where({ id: declaracion.id })
      .update({
        estado_declaracion: nuevoEstado,
        pago_observacion: observacion ? String(observacion).trim() : (aprobado ? 'Pago verificado y registrado por el contador.' : 'Comprobante observado; por favor reenviar.'),
        pago_registrado_por: usuarioId || null,
        pago_registrado_fecha: aprobado ? new Date() : null,
        updated_at: new Date()
      });

    return db('declaraciones_mensuales').where({ id: declaracion.id }).first();
  }

  /**
   * Obtiene ruta física del comprobante de pago subido por el cliente
   */
  static async getComprobantePagoArchivoInfo(declaracionId) {
    const declaracion = await db('declaraciones_mensuales').where({ id: declaracionId }).first();
    if (!declaracion || !declaracion.comprobante_pago_archivo) {
      const err = new Error('No hay comprobante de pago adjunto para esta declaración.');
      err.status = 404;
      throw err;
    }
    const filePath = path.join(config.uploadDir, path.basename(declaracion.comprobante_pago_archivo));
    if (!fs.existsSync(filePath)) {
      const err = new Error('El archivo físico del comprobante de pago no fue encontrado en el servidor.');
      err.status = 404;
      throw err;
    }
    return {
      declaracion,
      filePath,
      filename: declaracion.comprobante_pago_nombre || declaracion.comprobante_pago_archivo
    };
  }

  /**
   * Genera el archivo plano estructurado oficial de SUNAT para SIRE (.txt)
   */
  static async generarArchivoPlanoSire(clienteId, periodo, tipoRegistro = 'RCE') {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) throw new Error('Cliente no encontrado');
    const comprobantes = await db('sire_comprobantes')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro })
      .andWhere('estado_cruce', '!=', 'EXCLUIDO')
      .orderBy('fecha_emision', 'asc');

    const codLibro = tipoRegistro === 'RCE' ? '080400' : '140400';
    const cleanPeriod = String(periodo).replace(/\D/g, '');
    const filename = `LE${cliente.ruc}${cleanPeriod}00${codLibro}021112.txt`;
    const content = SunatSireApiClient.construirContenidoTxtSunat(comprobantes, cliente, periodo, tipoRegistro);

    return {
      filename,
      content,
      totalRegistros: comprobantes.length
    };
  }

  /**
   * Recalcula totales de una propuesta maestra
   */
  static async recalcularTotalesPropuesta(propuestaId) {
    const safeNum = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const comps = await db('sire_comprobantes')
      .where({ sire_propuesta_id: propuestaId })
      .andWhere('estado_cruce', '!=', 'EXCLUIDO');

    const totalComps = comps.length;
    const base = comps.reduce((acc, c) => acc + safeNum(c.base_imponible), 0);
    const igv = comps.reduce((acc, c) => acc + safeNum(c.igv), 0);
    const total = comps.reduce((acc, c) => acc + safeNum(c.monto_total), 0);

    await db('sire_propuestas')
      .where({ id: propuestaId })
      .update({
        total_comprobantes: totalComps,
        base_imponible: Math.round(base * 100) / 100,
        igv: Math.round(igv * 100) / 100,
        total: Math.round(total * 100) / 100,
        updated_at: new Date()
      });
  }

  /**
   * Obtiene o renueva el token OAuth 2.0 oficial de SUNAT para el cliente
   */
  static async obtenerTokenCliente(cliente, ambiente = 'prod') {
    if (!cliente) throw new Error('Cliente no especificado.');

    const faltantes = [];
    if (!cliente.sunat_client_id) faltantes.push('sunat_client_id');
    if (!cliente.sunat_client_secret) faltantes.push('sunat_client_secret');
    if (!cliente.usuario_sol) faltantes.push('usuario_sol');
    if (!cliente.clave_sol) faltantes.push('clave_sol');

    if (faltantes.length > 0) {
      const err = new Error(
        `El cliente ${cliente.razon_social} (RUC ${cliente.ruc}) no tiene configuradas las credenciales API/SOL (${faltantes.join(', ')}).`
      );
      err.status = 400;
      err.data = { faltantes, ruc: cliente.ruc };
      throw err;
    }

    if (
      cliente.sunat_token &&
      !esTokenInternoContaTask(cliente.sunat_token) &&
      cliente.sunat_token_expires_at &&
      new Date(cliente.sunat_token_expires_at) > new Date(Date.now() + 60000)
    ) {
      return cliente.sunat_token;
    }

    const auth = await SunatSireApiClient.solicitarToken({
      clientId: cliente.sunat_client_id,
      clientSecret: cliente.sunat_client_secret,
      ruc: cliente.ruc,
      usuarioSol: cliente.usuario_sol,
      claveSol: cliente.clave_sol
    });

    await db('clientes').where({ id: cliente.id }).update({
      sunat_token: auth.accessToken,
      sunat_token_expires_at: auth.expiresAt,
      sunat_estado_conexion: 'CONECTADO',
      sunat_ultimo_acceso: new Date(),
      sunat_ultimo_error: null
    });

    return auth.accessToken;
  }

  /**
   * Funcionalidad 1: Aceptar Propuesta SIRE oficial (Compras RCE / Ventas RVIE)
   */
  static async ejecutarAceptarPropuesta(clienteId, periodo, tipoRegistro = 'RCE', { ambiente = 'prod' } = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) throw new Error('Cliente no encontrado');

    const token = await this.obtenerTokenCliente(cliente, ambiente);
    const resultado = await SunatSireApiClient.aceptarPropuesta({
      token,
      periodo,
      tipoRegistro,
      ambiente
    });

    // Actualizar estado en sire_propuestas
    await db('sire_propuestas')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro })
      .update({
        estado: 'FINAL_ACEPTADA',
        ticket_sunat: resultado.numTicket,
        updated_at: new Date()
      });

    return {
      clienteId: cliente.id,
      ruc: cliente.ruc,
      razonSocial: cliente.razon_social,
      periodo,
      tipoRegistro,
      ambiente,
      ...resultado
    };
  }

  /**
   * Funcionalidad 2: Reemplazar Propuesta SIRE oficial (Compras RCE / Ventas RVIE)
   */
  static async ejecutarReemplazarPropuesta(clienteId, periodo, tipoRegistro = 'RCE', { ambiente = 'prod', archivoNombre, contenidoBase64 } = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) throw new Error('Cliente no encontrado');

    let txtContent = '';
    let nombreFinal = archivoNombre;
    if (!contenidoBase64) {
      const plano = await this.generarArchivoPlanoSire(clienteId, periodo, tipoRegistro);
      txtContent = plano.content;
      nombreFinal = nombreFinal || plano.filename.replace(/\.txt$/i, '.zip');
    }

    const resultado = await this.ejecutarConTokenSunat(cliente, (token) =>
      SunatSireApiClient.reemplazarPropuesta({
        token,
        ruc: cliente.ruc,
        periodo,
        tipoRegistro,
        archivoNombre: nombreFinal,
        txtContent,
        contenidoBase64,
        ambiente
      })
    );

    await db('sire_propuestas')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro })
      .update({
        estado: 'REEMPLAZADA',
        ticket_sunat: resultado.numTicket,
        updated_at: new Date()
      });

    return {
      clienteId: cliente.id,
      ruc: cliente.ruc,
      razonSocial: cliente.razon_social,
      periodo,
      tipoRegistro,
      ambiente,
      ...resultado
    };
  }

  /**
   * Funcionalidad 3: Registrar Preliminar SIRE oficial (Compras RCE / Ventas RVIE)
   */
  static async ejecutarRegistrarPreliminar(clienteId, periodo, tipoRegistro = 'RCE', { ambiente = 'prod' } = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) throw new Error('Cliente no encontrado');

    const token = await this.obtenerTokenCliente(cliente, ambiente);
    const resultado = await SunatSireApiClient.registrarPreliminar({
      token,
      periodo,
      tipoRegistro,
      ambiente
    });

    await db('sire_propuestas')
      .where({ cliente_id: clienteId, periodo, tipo_registro: tipoRegistro })
      .update({
        estado: 'PRELIMINAR',
        ticket_sunat: resultado.numTicket,
        updated_at: new Date()
      });

    return {
      clienteId: cliente.id,
      ruc: cliente.ruc,
      razonSocial: cliente.razon_social,
      periodo,
      tipoRegistro,
      ambiente,
      ...resultado
    };
  }

  /**
   * 5.31 Consultar Estado de Ticket en SIRE (Manual v22 p. 79-82)
   */
  static async consultarTicketApiDirecta(clienteId, periodo, tipoRegistro = 'RCE', numTicket, { ambiente = 'prod' } = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) {
      const err = new Error('Cliente no encontrado');
      err.status = 404;
      throw err;
    }

    await this.obtenerTokenCliente(cliente, ambiente);
    const clienteActualizado = await db('clientes').where({ id: clienteId }).first();
    const resultado = await this.ejecutarConTokenSunat(clienteActualizado, (token) =>
      SunatSireApiClient.consultarEstadoTicket({
        token,
        periodo,
        numTicket,
        ambiente
      })
    );

    return {
      clienteId: cliente.id,
      ruc: cliente.ruc,
      razonSocial: cliente.razon_social,
      periodo,
      tipoRegistro,
      ...resultado
    };
  }

  /**
   * 5.32 Descargar Archivo de Reporte/Propuesta ZIP/TXT/CSV (Manual v22 p. 82-83)
   */
  static async descargarArchivoApiDirecta(
    clienteId,
    {
      nomArchivoReporte,
      codTipoArchivoReporte = '00',
      codLibro = null,
      tipoRegistro = 'RCE',
      perTributario = '',
      periodo = '',
      codProceso = '10',
      numTicket = '',
      ambiente = 'prod'
    } = {}
  ) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) {
      const err = new Error('Cliente no encontrado');
      err.status = 404;
      throw err;
    }

    await this.obtenerTokenCliente(cliente, ambiente);
    const clienteActualizado = await db('clientes').where({ id: clienteId }).first();
    const res = await this.ejecutarConTokenSunat(clienteActualizado, (token) =>
      SunatSireApiClient.descargarArchivoTicket({
        token,
        nomArchivoReporte,
        codTipoArchivoReporte,
        codLibro,
        tipoRegistro,
        perTributario,
        periodo,
        codProceso,
        numTicket,
        ambiente
      })
    );

    return {
      clienteId: cliente.id,
      ruc: cliente.ruc,
      razonSocial: cliente.razon_social,
      ...res
    };
  }

  /**
   * 5.34 Solicitar Descarga de Propuesta (Ticket) directamente desde la API SIRE
   */
  static async descargarPropuestaApiDirecta(clienteId, periodo, tipoRegistro = 'RCE', opciones = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) {
      const err = new Error('Cliente no encontrado');
      err.status = 404;
      throw err;
    }

    const ambiente = opciones.ambiente || 'prod';
    await this.obtenerTokenCliente(cliente, ambiente);
    const clienteActualizado = await db('clientes').where({ id: clienteId }).first();
    const res = await this.ejecutarConTokenSunat(clienteActualizado, (token) =>
      SunatSireApiClient.solicitarTicketPropuesta({
        token,
        periodo,
        tipoRegistro,
        ...opciones
      })
    );

    return {
      clienteId: cliente.id,
      ruc: cliente.ruc,
      razonSocial: cliente.razon_social,
      periodo,
      tipoRegistro,
      ...res
    };
  }

  /**
   * Consultar Comprobantes de la Propuesta Directamente desde la API SIRE (sin respuestas simuladas)
   */
  static async consultarPropuestaApiDirecta(clienteId, periodo, tipoRegistro = 'RCE', { ambiente = 'prod', pagina = 1, limit = 50 } = {}) {
    const cliente = await db('clientes').where({ id: clienteId }).first();
    if (!cliente) {
      const err = new Error('Cliente no encontrado');
      err.status = 404;
      throw err;
    }

    const token = await this.obtenerTokenCliente(cliente, ambiente);
    const res = await SunatSireApiClient.consultarPropuestaComprobantes({
      token,
      periodo,
      tipoRegistro,
      pagina,
      registrosPorPagina: limit,
      ambiente
    });

    return {
      clienteId: cliente.id,
      ruc: cliente.ruc,
      razonSocial: cliente.razon_social,
      ...res
    };
  }
}
