import { MantenimientoModel } from '../models/Mantenimiento.js';

export async function getAnios(req, res, next) {
  try {
    const anios = await MantenimientoModel.getAnios();
    res.json({ success: true, anios });
  } catch (error) {
    next(error);
  }
}

export async function createAnio(req, res, next) {
  try {
    const { anio, descripcion, es_actual, activo, autogenerarPeriodos } = req.body;
    if (!anio) {
      return res.status(400).json({ error: 'El número de año es obligatorio (ej. 2026).' });
    }

    const nuevoAnio = await MantenimientoModel.createAnio({
      anio,
      descripcion,
      es_actual,
      activo,
      autogenerarPeriodos: autogenerarPeriodos !== false
    });

    res.status(201).json({
      success: true,
      message: `Año fiscal ${nuevoAnio.anio} creado exitosamente.`,
      anio: nuevoAnio
    });
  } catch (error) {
    next(error);
  }
}

export async function updateAnio(req, res, next) {
  try {
    const { id } = req.params;
    const { descripcion, activo, es_actual } = req.body;

    const updated = await MantenimientoModel.updateAnio(id, { descripcion, activo, es_actual });
    res.json({
      success: true,
      message: 'Año fiscal actualizado exitosamente.',
      anio: updated
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteAnio(req, res, next) {
  try {
    const { id } = req.params;
    await MantenimientoModel.deleteAnio(id);
    res.json({
      success: true,
      message: 'Año fiscal y sus periodos asociados han sido eliminados.'
    });
  } catch (error) {
    next(error);
  }
}

export async function generarPeriodosAnio(req, res, next) {
  try {
    const { anio } = req.params;
    const result = await MantenimientoModel.generarPeriodosParaAnio(parseInt(anio, 10));
    res.json({
      success: true,
      message: `Se generaron ${result.creados} periodos para el ejercicio ${result.anio}.`,
      result
    });
  } catch (error) {
    next(error);
  }
}

export async function getPeriodos(req, res, next) {
  try {
    const { anio, estado, soloActivos } = req.query;
    const periodos = await MantenimientoModel.getPeriodos({
      anio,
      estado,
      soloActivos: soloActivos === 'true'
    });
    res.json({ success: true, periodos });
  } catch (error) {
    next(error);
  }
}

export async function getPeriodoActual(req, res, next) {
  try {
    const periodo = await MantenimientoModel.getPeriodoActual();
    res.json({ success: true, periodo });
  } catch (error) {
    next(error);
  }
}

export async function createPeriodo(req, res, next) {
  try {
    const { anio, mes, codigo, nombre, estado, es_actual, fecha_inicio, fecha_fin, activo } = req.body;
    if (!anio || !mes) {
      return res.status(400).json({ error: 'Año y mes son obligatorios.' });
    }

    const nuevoPeriodo = await MantenimientoModel.createPeriodo({
      anio,
      mes,
      codigo,
      nombre,
      estado,
      es_actual,
      fecha_inicio,
      fecha_fin,
      activo
    });

    res.status(201).json({
      success: true,
      message: `Periodo fiscal ${nuevoPeriodo.codigo} registrado exitosamente.`,
      periodo: nuevoPeriodo
    });
  } catch (error) {
    next(error);
  }
}

export async function updatePeriodo(req, res, next) {
  try {
    const { id } = req.params;
    const { nombre, estado, fecha_inicio, fecha_fin, activo } = req.body;

    const updated = await MantenimientoModel.updatePeriodo(id, {
      nombre,
      estado,
      fecha_inicio,
      fecha_fin,
      activo
    });

    res.json({
      success: true,
      message: 'Periodo fiscal actualizado exitosamente.',
      periodo: updated
    });
  } catch (error) {
    next(error);
  }
}

export async function setPeriodoActual(req, res, next) {
  try {
    const { id } = req.params;
    const periodo = await MantenimientoModel.setPeriodoActual(id);

    res.json({
      success: true,
      message: `El periodo ${periodo.nombre} (${periodo.codigo}) ha sido establecido como el actual del sistema.`,
      periodo
    });
  } catch (error) {
    next(error);
  }
}

export async function deletePeriodo(req, res, next) {
  try {
    const { id } = req.params;
    await MantenimientoModel.deletePeriodo(id);
    res.json({
      success: true,
      message: 'Periodo fiscal eliminado exitosamente.'
    });
  } catch (error) {
    next(error);
  }
}
