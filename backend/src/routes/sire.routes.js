import { Router } from 'express';
import { SireController } from '../controllers/sire.controller.js';
import { authenticateToken, requireRole } from '../middlewares/auth.middleware.js';
import { uploadSustento } from '../middlewares/upload.middleware.js';

const router = Router();

router.use(authenticateToken);

// Propuestas SIRE y Comprobantes
router.get('/tipos-comprobante', SireController.getTiposComprobante);
router.get('/:clienteId/propuesta', SireController.getPropuesta);
router.post('/:clienteId/extraer', SireController.extraerPropuesta);
router.post('/:clienteId/test-api', SireController.testApiConexion);
router.patch('/comprobantes/:comprobanteId/excluir', SireController.excluirComprobante);
router.patch('/comprobantes/:comprobanteId/incluir', SireController.incluirComprobante);
router.delete('/comprobantes/:comprobanteId', SireController.eliminarComprobante);
router.post('/:clienteId/comprobantes/manual', SireController.agregarManual);
router.post('/:clienteId/comprobantes/importar-txt', SireController.importarMasivoTxt);
router.post('/:clienteId/consolidar', SireController.consolidarPropuesta);

// Liquidación Mensual de Impuestos (Formulario 621), Constancia, NPS y Pago Cliente
router.get('/:clienteId/liquidacion', SireController.calcularLiquidacion);
router.put('/:clienteId/liquidacion/comparar', SireController.compararCalculoSunat);
router.post('/:clienteId/declarar-nps', SireController.declararNps);
router.post('/:clienteId/notificar-pago', SireController.notificarClientePago);
router.get('/:clienteId/constancia-presentacion', SireController.descargarConstanciaPresentacion);
router.get('/:clienteId/archivo-plano', SireController.descargarPlano);

// Flujo Cliente <-> Contador de Pago de Tributos (NPS)
router.get('/cliente/:ruc/declaraciones', SireController.getDeclaracionesCliente);
router.post('/declaraciones/:declaracionId/comprobante-pago', uploadSustento.single('comprobante'), SireController.subirComprobantePago);
router.patch('/declaraciones/:declaracionId/registrar-pago', requireRole('CONTADOR'), SireController.registrarPagoContador);
router.get('/declaraciones/:declaracionId/comprobante-pago/file', SireController.getComprobantePagoFile);

// Servicios Mínimos Oficiales API SUNAT SIRE (Consumo Directo)
router.post('/:clienteId/api-directa/aceptar-propuesta', SireController.aceptarPropuestaApi);
router.post('/:clienteId/api-directa/reemplazar-propuesta', SireController.reemplazarPropuestaApi);
router.post('/:clienteId/api-directa/registrar-preliminar', SireController.registrarPreliminarApi);
router.get('/:clienteId/api-directa/consultar-ticket', SireController.consultarTicketApi);
router.get('/:clienteId/api-directa/descargar-archivo', SireController.descargarArchivoApi);
router.get('/:clienteId/api-directa/consultar-propuesta', SireController.consultarPropuestaDirectaApi);
router.get('/:clienteId/api-directa/descargar-propuesta', SireController.descargarPropuestaDirectaApi);

export default router;
