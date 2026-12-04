import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { whatsappService } from '../services/whatsapp.service.js';
import { Notificacion } from '../models/Notificacion.js';
import { WhatsAppMensaje } from '../models/WhatsAppMensaje.js';
import { Transaccion } from '../models/Transaccion.js';
import { DocumentoSustento } from '../models/DocumentoSustento.js';
import { Cliente } from '../models/Cliente.js';
import { HistorialAuditoria } from '../models/HistorialAuditoria.js';
import { ResponseView } from '../views/response.view.js';
import { config } from '../config/env.js';

/**
 * Controlador de WhatsApp Web JS (Patrón MVC en Tiempo Real)
 */
export async function getWhatsAppStatus(_req, res) {
  const status = whatsappService.getStatus();
  return ResponseView.success(res, { whatsapp: status });
}

/**
 * Canal en tiempo real SSE (Server-Sent Events) para transmitir actualizaciones
 * del código QR, cambios de estado y mensajes de chat en vivo sin recargar la página.
 */
export function streamWhatsAppEvents(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*'
  });

  const sendStatus = () => {
    const data = JSON.stringify({ type: 'status', data: whatsappService.getStatus() });
    res.write(`data: ${data}\n\n`);
  };

  const onChatMessage = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  // Enviar estado inmediato al conectarse
  sendStatus();

  const onUpdate = () => sendStatus();

  whatsappService.on('qr', onUpdate);
  whatsappService.on('pairing-code', onUpdate);
  whatsappService.on('connected', onUpdate);
  whatsappService.on('disconnected', onUpdate);
  whatsappService.on('status', onUpdate);
  whatsappService.on('chat_message', onChatMessage);

  // Heartbeat cada 10 segundos para mantener la conexión activa
  const timer = setInterval(() => {
    res.write(': ping\n\n');
  }, 10000);

  req.on('close', () => {
    clearInterval(timer);
    whatsappService.off('qr', onUpdate);
    whatsappService.off('pairing-code', onUpdate);
    whatsappService.off('connected', onUpdate);
    whatsappService.off('disconnected', onUpdate);
    whatsappService.off('status', onUpdate);
    whatsappService.off('chat_message', onChatMessage);
  });
}

export async function configureWhatsAppAccount(req, res, next) {
  try {
    const { phoneNumber, pushname } = req.body;
    const status = await whatsappService.updateConfig({ phoneNumber, pushname });
    return ResponseView.success(res, {
      message: 'Configuración de cuenta y número de WhatsApp actualizada correctamente.',
      whatsapp: status
    });
  } catch (error) {
    next(error);
  }
}

export async function requestPairingCodeWhatsApp(req, res, next) {
  try {
    const { phoneNumber, pushname } = req.body;
    if (!phoneNumber) {
      return ResponseView.error(res, 'Debe ingresar el número de teléfono para generar el código de vinculación.', 400);
    }
    const result = await whatsappService.requestPairingCode(phoneNumber, pushname);
    return ResponseView.success(res, {
      message: 'Código de vinculación generado con éxito.',
      ...result,
      whatsapp: whatsappService.getStatus()
    });
  } catch (error) {
    next(error);
  }
}

export async function initializeWhatsApp(_req, res, next) {
  try {
    const result = await whatsappService.initialize();
    return ResponseView.success(res, {
      message: 'Sesión de WhatsApp Web iniciada. Escanee el código QR.',
      result
    });
  } catch (error) {
    next(error);
  }
}

export async function confirmScanWhatsApp(req, res, next) {
  try {
    const { phoneNumber, pushname } = req.body;
    const status = await whatsappService.confirmScan({
      phoneNumber: phoneNumber || '51987112233',
      pushname: pushname || 'Estudio Contable Lozano & Asociados'
    });

    return ResponseView.success(res, {
      message: 'WhatsApp Web conectado exitosamente.',
      whatsapp: status
    });
  } catch (error) {
    next(error);
  }
}

export async function disconnectWhatsApp(_req, res, next) {
  try {
    const result = await whatsappService.disconnect();
    return ResponseView.success(res, result);
  } catch (error) {
    next(error);
  }
}

export async function sendTestMessage(req, res, next) {
  try {
    const { to, message, mensaje } = req.body;
    const msg = message || mensaje;

    if (!to || !msg) {
      return ResponseView.error(res, 'Debe especificar el número de destino y el mensaje.', 400);
    }

    // Enviar a través de la instancia de WhatsAppWebJS
    const result = await whatsappService.sendMessage(to, msg);

    // Registrar en la tabla de notificaciones para auditoría (RF-C03 Criterio 4)
    await Notificacion.create({
      clienteId: null,
      transaccionId: null,
      canal: 'WHATSAPP',
      destinatario: result.to,
      asunto: 'Mensaje de prueba directo',
      mensaje: msg,
      estado: 'ENVIADO'
    });

    return ResponseView.success(res, {
      message: 'Mensaje de WhatsApp enviado directamente con éxito.',
      result
    });
  } catch (error) {
    return ResponseView.error(res, error.message, 400);
  }
}

/**
 * Obtener lista de conversaciones agrupadas por contacto
 */
export async function getConversaciones(_req, res, next) {
  try {
    const conversaciones = await WhatsAppMensaje.getConversaciones();
    return ResponseView.success(res, { conversaciones });
  } catch (error) {
    next(error);
  }
}

/**
 * Obtener historial de mensajes de un chat específico
 */
export async function getMensajesPorTelefono(req, res, next) {
  try {
    const { phoneNumber } = req.params;
    const mensajes = await WhatsAppMensaje.getMensajesPorTelefono(phoneNumber);
    // Auto-marcar como leídos los mensajes recibidos
    await WhatsAppMensaje.marcarLeidos(phoneNumber);
    return ResponseView.success(res, { mensajes });
  } catch (error) {
    next(error);
  }
}

/**
 * Enviar mensaje de chat interactivo en tiempo real
 */
export async function enviarMensajeChat(req, res, next) {
  try {
    const { to, message, mensaje } = req.body;
    const text = message || mensaje;

    if (!to || !text) {
      return ResponseView.error(res, 'Debe especificar el número de destino y el mensaje.', 400);
    }

    const result = await whatsappService.sendMessage(to, text);
    return ResponseView.success(res, {
      message: 'Mensaje enviado exitosamente vía WhatsApp.',
      ...result
    });
  } catch (error) {
    return ResponseView.error(res, error.message, 400);
  }
}

/**
 * Marcar chat como leído
 */
export async function marcarChatLeido(req, res, next) {
  try {
    const { phoneNumber } = req.params;
    await WhatsAppMensaje.marcarLeidos(phoneNumber);
    return ResponseView.success(res, { message: 'Chat marcado como leído.' });
  } catch (error) {
    next(error);
  }
}

/**
 * Eliminar una conversación completa de WhatsApp por número telefónico
 */
export async function eliminarChat(req, res, next) {
  try {
    const { phoneNumber } = req.params;
    const deletedCount = await WhatsAppMensaje.deleteConversacion(phoneNumber);
    return ResponseView.success(res, {
      message: 'Conversación eliminada correctamente.',
      deletedCount
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Descargar o visualizar archivo multimedia recibido por WhatsApp
 */
export async function descargarMediaChat(req, res, next) {
  try {
    const { mensajeId } = req.params;
    const download = req.query.download === 'true';
    const msg = await WhatsAppMensaje.findById(mensajeId);

    if (!msg || !msg.media_url) {
      return ResponseView.error(res, 'Archivo adjunto no encontrado en el mensaje.', 404);
    }

    const filePath = path.join(config.uploadDir, path.basename(msg.media_url));
    if (!fs.existsSync(filePath)) {
      return ResponseView.error(res, 'El archivo físico no existe o fue eliminado del servidor.', 404);
    }

    const nombre = msg.media_name || path.basename(msg.media_url);
    res.setHeader('Content-Type', msg.media_type || 'application/octet-stream');

    if (download) {
      return res.download(filePath, nombre);
    }
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(nombre)}"`);
    return fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    next(error);
  }
}

/**
 * Copia el archivo de WhatsApp al formato sustento-... para vincularlo a una transacción
 */
function copiarMediaParaSustento(msg) {
  const srcPath = path.join(config.uploadDir, path.basename(msg.media_url));
  if (!fs.existsSync(srcPath)) {
    const err = new Error('El archivo físico de WhatsApp no existe en el servidor.');
    err.status = 404;
    throw err;
  }
  const ext = path.extname(msg.media_name || msg.media_url) || '';
  const nombreArchivo = `sustento-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const destPath = path.join(config.uploadDir, nombreArchivo);
  fs.copyFileSync(srcPath, destPath);
  const { size } = fs.statSync(destPath);
  return {
    nombreArchivo,
    nombreOriginal: msg.media_name || nombreArchivo,
    rutaArchivo: destPath,
    mimeType: msg.media_type || 'application/octet-stream',
    tamanoBytes: size
  };
}

/**
 * Vincular un adjunto recibido por WhatsApp a un documento (transacción) existente
 */
export async function vincularMediaADocumento(req, res, next) {
  try {
    const { mensajeId } = req.params;
    const { transaccionId } = req.body || {};

    if (!transaccionId) {
      return ResponseView.error(res, 'Debe seleccionar un documento existente para vincular.', 400);
    }

    const msg = await WhatsAppMensaje.findById(mensajeId);
    if (!msg || !msg.media_url) {
      return ResponseView.error(res, 'El mensaje no contiene un archivo adjunto descargado.', 404);
    }

    const trx = await Transaccion.findById(transaccionId);
    if (!trx) {
      return ResponseView.error(res, 'Documento / transacción no encontrada.', 404);
    }

    let copia;
    try {
      copia = copiarMediaParaSustento(msg);
    } catch (e) {
      return ResponseView.error(res, e.message, e.status || 404);
    }

    const documentoId = await DocumentoSustento.create({
      transaccionId: trx.id,
      ...copia,
      subidoPorUsuarioId: req.user.id,
      estadoRevision: 'PENDIENTE'
    });

    const estadoAnterior = trx.estado_sustento;
    await Transaccion.updateEstado(trx.id, 'SUSTENTO_RECIBIDO', trx.observaciones || null);

    await HistorialAuditoria.create({
      transaccionId: trx.id,
      usuarioId: req.user.id,
      accion: 'VINCULACION_WHATSAPP',
      estadoAnterior,
      estadoNuevo: 'SUSTENTO_RECIBIDO',
      motivo: `Adjunto ${copia.nombreOriginal} vinculado desde WhatsApp (+${msg.phone_number})`
    });

    return ResponseView.success(res, {
      message: 'Adjunto vinculado correctamente al documento.',
      documentoId,
      transaccionId: trx.id
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Crear un nuevo documento (transacción) y adjuntarle el archivo recibido por WhatsApp
 */
export async function crearDocumentoDesdeMedia(req, res, next) {
  try {
    const { mensajeId } = req.params;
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
      monto_total = 0,
      observaciones = ''
    } = req.body || {};

    const msg = await WhatsAppMensaje.findById(mensajeId);
    if (!msg || !msg.media_url) {
      return ResponseView.error(res, 'El mensaje no contiene un archivo adjunto descargado.', 404);
    }

    const clienteIdFinal = cliente_id || msg.cliente_id;
    if (!clienteIdFinal) {
      return ResponseView.error(res, 'Debe seleccionar un cliente MYPE.', 400);
    }
    const cliente = await Cliente.findById(clienteIdFinal);
    if (!cliente) {
      return ResponseView.error(res, 'Cliente no encontrado.', 404);
    }

    const periodoClean = String(periodo || new Date().toISOString().slice(0, 7)).trim();
    if (!/^\d{4}-\d{2}$/.test(periodoClean)) {
      return ResponseView.error(res, 'El periodo fiscal debe tener formato YYYY-MM.', 400);
    }

    const numeroClean = String(numero_comprobante || '').trim();
    if (!numeroClean) {
      return ResponseView.error(res, 'Debe ingresar el número de comprobante o documento.', 400);
    }

    const montoNum = Number(monto_total);
    if (!Number.isFinite(montoNum) || montoNum < 0) {
      return ResponseView.error(res, 'El monto total debe ser válido (>= 0).', 400);
    }

    let copia;
    try {
      copia = copiarMediaParaSustento(msg);
    } catch (e) {
      return ResponseView.error(res, e.message, e.status || 404);
    }

    const monedaClean = String(moneda || 'PEN').trim().toUpperCase();
    const igvNum = Math.round((montoNum - montoNum / 1.18) * 100) / 100;
    const bancarizado = (monedaClean === 'PEN' && montoNum >= 2000) || (monedaClean === 'USD' && montoNum >= 500);

    const newTrxId = await Transaccion.create({
      cliente_id: Number(clienteIdFinal),
      periodo: periodoClean,
      tipo_operacion: String(tipo_operacion || 'COMPRA').trim().toUpperCase(),
      comprobante_tipo: String(comprobante_tipo || 'FACTURA').trim().toUpperCase(),
      numero_comprobante: numeroClean,
      emisor_ruc: String(emisor_ruc || '').trim() || null,
      emisor_razon_social: String(emisor_razon_social || '').trim() || null,
      fecha_emision: String(fecha_emision || '').trim() || new Date().toISOString().slice(0, 10),
      moneda: monedaClean,
      monto_total: Math.round(montoNum * 100) / 100,
      monto_igv: igvNum,
      requiere_bancarizacion: bancarizado ? 1 : 0,
      estado_sustento: 'SUSTENTO_RECIBIDO',
      observaciones: String(observaciones || '').trim() || `Adjunto recibido por WhatsApp: ${copia.nombreOriginal}`
    });

    const documentoId = await DocumentoSustento.create({
      transaccionId: newTrxId,
      ...copia,
      subidoPorUsuarioId: req.user.id,
      estadoRevision: 'PENDIENTE'
    });

    await HistorialAuditoria.create({
      transaccionId: newTrxId,
      usuarioId: req.user.id,
      accion: 'CREACION_DESDE_WHATSAPP',
      estadoAnterior: null,
      estadoNuevo: 'SUSTENTO_RECIBIDO',
      motivo: `Documento creado y adjunto ${copia.nombreOriginal} vinculado desde WhatsApp (+${msg.phone_number})`
    });

    const transaccion = await Transaccion.findById(newTrxId);
    return ResponseView.success(
      res,
      {
        message: 'Documento creado y archivo adjuntado correctamente.',
        transaccion,
        documentoId
      },
      201
    );
  } catch (error) {
    next(error);
  }
}

/**
 * Simular mensaje recibido de un cliente (para demostración o pruebas en vivo)
 */
export async function simularMensajeEntrante(req, res, next) {
  try {
    const { from, senderName, text, mediaUrl, mediaType, mediaName } = req.body;
    const result = await whatsappService.simularMensajeEntrante({
      from,
      senderName,
      text,
      mediaUrl,
      mediaType,
      mediaName
    });
    return ResponseView.success(res, {
      message: 'Mensaje de WhatsApp simulado recibido con éxito en tiempo real.',
      mensaje: result
    });
  } catch (error) {
    next(error);
  }
}

