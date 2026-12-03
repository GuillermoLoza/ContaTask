import { SireService } from '../services/sire.service.js';
import { SunatSireApiClient } from '../services/sire-api.client.js';

export class SireController {
  static getTiposComprobante(req, res) {
    res.json({ success: true, tipos: SunatSireApiClient.TIPOS_COMPROBANTE_SIRE });
  }
  static async getPropuesta(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo, tipo = 'RCE' } = req.query;
      const data = await SireService.getPropuesta(clienteId, periodo, tipo);
      res.json({ success: true, ...data });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async extraerPropuesta(req, res) {
    try {
      const { clienteId } = req.params;
      const {
        periodo,
        tipo = 'RCE',
        ambiente = 'prod',
        forzarApi = false,
        codTipoArchivo,
        codOrigenEnvio,
        fecEmisionIni,
        fecEmisionFin,
        codTipoCDP,
        numSerieCDP,
        numCDP,
        codInconsistencia,
        codCar,
        numDocAdquiriente,
        mtoDesde,
        mtoHasta
      } = req.body;
      const result = await SireService.extraerPropuestaSire(clienteId, periodo, tipo, {
        ambiente,
        forzarApi,
        codTipoArchivo,
        codOrigenEnvio,
        fecEmisionIni,
        fecEmisionFin,
        codTipoCDP,
        numSerieCDP,
        numCDP,
        codInconsistencia,
        codCar,
        numDocAdquiriente,
        mtoDesde,
        mtoHasta
      });
      res.json({
        success: true,
        message: result.archivo
          ? `Propuesta SIRE descargada desde SUNAT (${result.totalRegistrosApi} comprobantes).`
          : 'Ticket SIRE generado en SUNAT; el archivo aún está en procesamiento.',
        propuesta: result.propuesta,
        numTicket: result.numTicket,
        estadoTicket: result.estadoTicket,
        archivo: result.archivo,
        urlConsultada: result.urlConsultada,
        statusHttp: result.statusHttp,
        totalRegistrosApi: result.totalRegistrosApi,
        rawResponse: result.rawResponse
      });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async testApiConexion(req, res) {
    try {
      const { clienteId } = req.params;
      const { ambiente = 'prod' } = req.body || {};
      const resultado = await SireService.testConexionApiSire(clienteId, { ambiente });
      res.json({ success: true, ...resultado });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async excluirComprobante(req, res) {
    try {
      const { comprobanteId } = req.params;
      const { motivo, excluirEnSunat = true, fase, ambiente = 'prod' } = req.body || {};
      const resultado = await SireService.excluirComprobante(comprobanteId, motivo, {
        excluirEnSunat,
        fase,
        ambiente
      });
      res.json({
        success: true,
        message: resultado.sunat
          ? 'Comprobante excluido directamente en SUNAT SIRE.'
          : 'Comprobante excluido de la propuesta.',
        warning: resultado.warning || null,
        comprobante: resultado.comprobante,
        sunat: resultado.sunat
      });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async incluirComprobante(req, res) {
    try {
      const { comprobanteId } = req.params;
      const { incluirEnSunat = true, ambiente = 'prod' } = req.body || {};
      const resultado = await SireService.incluirComprobante(comprobanteId, {
        incluirEnSunat,
        ambiente
      });
      res.json({
        success: true,
        message: resultado.sunat
          ? 'Comprobante reincorporado directamente en SUNAT SIRE.'
          : 'Comprobante reincorporado a la propuesta.',
        warning: resultado.warning || null,
        comprobante: resultado.comprobante,
        sunat: resultado.sunat
      });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async agregarManual(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo } = req.query;
      const periodoFinal = periodo || req.body?.periodo || '2026-08';
      const resultado = await SireService.agregarComprobanteManual(clienteId, periodoFinal, req.body);
      res.json({
        success: true,
        message: resultado.sunat?.numTicket
          ? `Comprobante registrado y enviado a SUNAT SIRE. Ticket: ${resultado.sunat.numTicket}`
          : 'Comprobante agregado al registro SIRE de ContaTask.',
        warning: resultado.warning || null,
        comprobante: resultado.comprobante,
        sunat: resultado.sunat
      });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async importarMasivoTxt(req, res) {
    try {
      const { clienteId } = req.params;
      const {
        periodo = '2026-08',
        tipo = 'RCE',
        txtContent,
        registrarEnSunat = true,
        fase = 'propuesta',
        ambiente = 'prod'
      } = req.body;
      const resultado = await SireService.importarComprobantesMasivoTxt(clienteId, periodo, tipo, {
        txtContent,
        registrarEnSunat,
        fase,
        ambiente
      });
      res.json({
        success: true,
        message: resultado.sunat?.numTicket
          ? `${resultado.totalImportados} comprobante(s) importados y enviados a SUNAT SIRE. Ticket: ${resultado.sunat.numTicket}`
          : `${resultado.totalImportados} comprobante(s) importados al registro de ContaTask.`,
        ...resultado
      });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async eliminarComprobante(req, res) {
    try {
      const { comprobanteId } = req.params;
      const eliminarEnSunat = String(req.query.eliminarEnSunat ?? req.body?.eliminarEnSunat ?? 'false') === 'true';
      const fase = req.query.fase || req.body?.fase || 'propuesta';
      const ambiente = req.query.ambiente || req.body?.ambiente || 'prod';
      const resultado = await SireService.eliminarComprobante(comprobanteId, {
        eliminarEnSunat,
        fase,
        ambiente
      });
      res.json({
        success: true,
        message: resultado.sunat
          ? 'Comprobante eliminado de ContaTask y de SUNAT SIRE.'
          : 'Comprobante eliminado del registro.',
        ...resultado
      });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async consolidarPropuesta(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo, tipo = 'RCE' } = req.body;
      const propuesta = await SireService.consolidarPropuestaFinal(clienteId, periodo || '2026-08', tipo);
      res.json({ success: true, message: 'Propuesta final consolidada y lista para SUNAT.', propuesta });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async calcularLiquidacion(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo } = req.query;
      const liquidacion = await SireService.calcularLiquidacionMensual(clienteId, periodo || '2026-08');
      res.json({ success: true, liquidacion });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async compararCalculoSunat(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo = '2026-08', calculoSunatIgv, calculoSunatRenta, coeficienteRenta } = req.body;
      const liquidacion = await SireService.calcularLiquidacionMensual(clienteId, periodo, {
        calculoSunatIgv,
        calculoSunatRenta,
        coeficienteRenta
      });
      res.json({
        success: true,
        message: liquidacion.estado_coincidencia === 'COINCIDE'
          ? 'Los cálculos internos coinciden con la proyección SUNAT.'
          : 'Se detectó discrepancia entre el cálculo interno y SUNAT. Revise registros o coeficiente.',
        liquidacion
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async declararNps(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo, nps, numeroOrdenDj, enviarNotificacion = true } = req.body;
      const declaracion = await SireService.declararYGenerarNps(clienteId, periodo || '2026-08', {
        nps,
        numeroOrdenDj,
        enviarNotificacion
      });
      res.json({ success: true, message: 'Declaración jurada registrada y NPS generado.', declaracion });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async notificarClientePago(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo = '2026-08' } = req.body;
      const resultado = await SireService.notificarClienteLiquidacion(clienteId, periodo);
      res.json({
        success: true,
        message: 'Notificación de tributo, NPS y fecha límite enviada al cliente.',
        ...resultado
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async descargarConstanciaPresentacion(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo = '2026-08' } = req.query;
      const constancia = await SireService.generarConstanciaPresentacion(clienteId, periodo);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${constancia.filename}"`);
      res.send(constancia.content);
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getDeclaracionesCliente(req, res) {
    try {
      const { ruc } = req.params;
      if (req.user?.rol === 'CLIENTE' && req.user?.ruc && req.user.ruc !== String(ruc).trim()) {
        return res.status(403).json({ success: false, error: 'Acceso denegado a declaraciones de otro RUC.' });
      }
      const declaraciones = await SireService.listarDeclaracionesPorRuc(ruc);
      res.json({ success: true, declaraciones });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async subirComprobantePago(req, res) {
    try {
      const { declaracionId } = req.params;
      const { numeroOperacion, montoPagado, banco } = req.body;
      const infoActual = await SireService.listarDeclaracionesPorRuc(req.user?.ruc || '');
      if (req.user?.rol === 'CLIENTE' && !infoActual.some(d => String(d.id) === String(declaracionId))) {
        return res.status(403).json({ success: false, error: 'Acceso denegado a esta declaración.' });
      }
      const declaracion = await SireService.subirComprobantePagoCliente(declaracionId, req.file, {
        numeroOperacion,
        montoPagado,
        banco
      });
      res.json({
        success: true,
        message: 'Comprobante de pago enviado correctamente al contador.',
        declaracion
      });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, error: err.message });
    }
  }

  static async registrarPagoContador(req, res) {
    try {
      const { declaracionId } = req.params;
      const { aprobado = true, observacion } = req.body;
      const declaracion = await SireService.registrarPagoClienteContador(declaracionId, req.user?.id, {
        aprobado,
        observacion
      });
      res.json({
        success: true,
        message: aprobado
          ? 'Comprobante de pago registrado y validado (Estado: PAGADO).'
          : 'Comprobante de pago observado; el cliente deberá reenviarlo.',
        declaracion
      });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, error: err.message });
    }
  }

  static async getComprobantePagoFile(req, res) {
    try {
      const { declaracionId } = req.params;
      const info = await SireService.getComprobantePagoArchivoInfo(declaracionId);
      if (req.user?.rol === 'CLIENTE' && req.user?.ruc !== info.declaracion.cliente_ruc) {
        return res.status(403).json({ success: false, error: 'Acceso denegado al comprobante de pago.' });
      }
      res.setHeader('Content-Disposition', `inline; filename="${info.filename}"`);
      res.sendFile(info.filePath);
    } catch (err) {
      res.status(err.status || 500).json({ success: false, error: err.message });
    }
  }

  static async descargarPlano(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo, tipo = 'RCE' } = req.query;
      const plano = await SireService.generarArchivoPlanoSire(clienteId, periodo || '2026-08', tipo);
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${plano.filename}"`);
      res.send(plano.content);
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Operaciones Directas API SUNAT SIRE (Compras RCE / Ventas RVIE)
   */
  static async aceptarPropuestaApi(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo = '2026-08', tipo = 'RCE', ambiente = 'prod' } = req.body;
      const resultado = await SireService.ejecutarAceptarPropuesta(clienteId, periodo, tipo, { ambiente });
      res.json({ success: true, ...resultado });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async reemplazarPropuestaApi(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo = '2026-08', tipo = 'RCE', ambiente = 'prod', archivoNombre, contenidoBase64 } = req.body;
      const resultado = await SireService.ejecutarReemplazarPropuesta(clienteId, periodo, tipo, {
        ambiente,
        archivoNombre,
        contenidoBase64
      });
      res.json({ success: true, ...resultado });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async registrarPreliminarApi(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo = '2026-08', tipo = 'RCE', ambiente = 'prod' } = req.body;
      const resultado = await SireService.ejecutarRegistrarPreliminar(clienteId, periodo, tipo, { ambiente });
      res.json({ success: true, ...resultado });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async consultarTicketApi(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo = '2026-08', tipo = 'RCE', ticket, ambiente = 'prod' } = req.query;
      if (!ticket) {
        return res.status(400).json({ success: false, error: 'Debe especificar el número de ticket a consultar' });
      }
      const resultado = await SireService.consultarTicketApiDirecta(clienteId, periodo, tipo, ticket, { ambiente });
      res.json({ success: true, ...resultado });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async descargarPropuestaDirectaApi(req, res) {
    try {
      const { clienteId } = req.params;
      const {
        periodo = '2026-08',
        tipo = 'RCE',
        codTipoArchivo = '0',
        codOrigenEnvio = '2',
        fecEmisionIni,
        fecEmisionFin,
        codTipoCDP,
        numSerieCDP,
        numCDP,
        codInconsistencia,
        codCar,
        numDocAdquiriente,
        mtoDesde,
        mtoHasta,
        ambiente = 'prod'
      } = req.query;

      const resultado = await SireService.descargarPropuestaApiDirecta(clienteId, periodo, tipo, {
        codTipoArchivo,
        codOrigenEnvio,
        fecEmisionIni,
        fecEmisionFin,
        codTipoCDP,
        numSerieCDP,
        numCDP,
        codInconsistencia,
        codCar,
        numDocAdquiriente,
        mtoDesde,
        mtoHasta,
        ambiente
      });
      res.json({ success: true, ...resultado });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async descargarArchivoApi(req, res) {
    try {
      const { clienteId } = req.params;
      const {
        nomArchivoReporte,
        codTipoArchivoReporte = '00',
        codLibro = null,
        tipoRegistro = 'RCE',
        perTributario = '',
        periodo = '',
        codProceso = '10',
        numTicket = '',
        ambiente = 'prod',
        download = 'false'
      } = req.query;
      const resultado = await SireService.descargarArchivoApiDirecta(clienteId, {
        nomArchivoReporte,
        codTipoArchivoReporte,
        codLibro,
        tipoRegistro,
        perTributario,
        periodo,
        codProceso,
        numTicket,
        ambiente
      });

      if (download === 'true' && resultado.buffer) {
        res.setHeader('Content-Type', resultado.contentType || 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${resultado.filename}"`);
        return res.send(resultado.buffer);
      }

      res.json({
        success: true,
        filename: resultado.filename,
        contentType: resultado.contentType,
        sizeBytes: resultado.sizeBytes,
        isZip: resultado.isZip,
        base64: resultado.base64,
        archivosInternos: (resultado.extractedFiles || []).map(f => f.name),
        urlConsultada: resultado.urlConsultada,
        statusHttp: resultado.statusHttp
      });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }

  static async consultarPropuestaDirectaApi(req, res) {
    try {
      const { clienteId } = req.params;
      const { periodo = '2026-08', tipo = 'RCE', ambiente = 'prod', pagina = 1, limit = 50 } = req.query;
      const resultado = await SireService.consultarPropuestaApiDirecta(clienteId, periodo, tipo, {
        ambiente,
        pagina: Number(pagina),
        limit: Number(limit)
      });
      res.json({ success: true, ...resultado });
    } catch (err) {
      const httpStatus = err.status === 401 ? 502 : (err.status >= 400 && err.status < 600 ? err.status : 500);
      res.status(httpStatus).json({
        success: false,
        error: err.message,
        statusHttpSunat: err.status || null,
        urlSunat: err.url || null,
        rawSunat: err.data || null
      });
    }
  }
}
