import { Router } from 'express';
import {
  getAnios,
  createAnio,
  updateAnio,
  deleteAnio,
  generarPeriodosAnio,
  getPeriodos,
  getPeriodoActual,
  createPeriodo,
  updatePeriodo,
  setPeriodoActual,
  deletePeriodo
} from '../controllers/mantenimiento.controller.js';
import { authenticateToken, requireRole } from '../middlewares/auth.middleware.js';

const router = Router();

// ==========================================
// AÑOS FISCALES
// ==========================================
router.get('/anios', authenticateToken, getAnios);
router.post('/anios', authenticateToken, requireRole('CONTADOR'), createAnio);
router.put('/anios/:id', authenticateToken, requireRole('CONTADOR'), updateAnio);
router.delete('/anios/:id', authenticateToken, requireRole('CONTADOR'), deleteAnio);
router.post('/anios/:anio/generar-periodos', authenticateToken, requireRole('CONTADOR'), generarPeriodosAnio);

// ==========================================
// PERIODOS FISCALES
// ==========================================
router.get('/periodos', authenticateToken, getPeriodos);
router.get('/periodo-actual', authenticateToken, getPeriodoActual);
router.post('/periodos', authenticateToken, requireRole('CONTADOR'), createPeriodo);
router.put('/periodos/:id', authenticateToken, requireRole('CONTADOR'), updatePeriodo);
router.put('/periodos/:id/actual', authenticateToken, requireRole('CONTADOR'), setPeriodoActual);
router.delete('/periodos/:id', authenticateToken, requireRole('CONTADOR'), deletePeriodo);

export default router;
