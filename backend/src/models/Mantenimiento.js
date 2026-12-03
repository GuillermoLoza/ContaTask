import { db } from '../config/database.js';

const MESES_NOMBRES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export class MantenimientoModel {
  // ==========================================
  // GESTIÓN DE AÑOS FISCALES
  // ==========================================
  static async getAnios() {
    return db('anios_fiscales as a')
      .leftJoin('periodos_fiscales as p', 'p.anio_id', 'a.id')
      .select(
        'a.id',
        'a.anio',
        'a.descripcion',
        'a.es_actual',
        'a.activo',
        'a.created_at',
        'a.updated_at',
        db.raw('COUNT(p.id) as total_periodos')
      )
      .groupBy('a.id', 'a.anio', 'a.descripcion', 'a.es_actual', 'a.activo', 'a.created_at', 'a.updated_at')
      .orderBy('a.anio', 'desc');
  }

  static async getAnioById(id) {
    return db('anios_fiscales').where('id', id).first();
  }

  static async getAnioByNumero(anio) {
    return db('anios_fiscales').where('anio', anio).first();
  }

  static async createAnio({ anio, descripcion, es_actual = false, activo = true, autogenerarPeriodos = true }) {
    const anioNum = parseInt(anio, 10);
    const existing = await this.getAnioByNumero(anioNum);
    if (existing) {
      throw new Error(`El año fiscal ${anioNum} ya se encuentra registrado.`);
    }

    return db.transaction(async (trx) => {
      if (es_actual) {
        await trx('anios_fiscales').update({ es_actual: false, updated_at: trx.fn.now() });
      }

      const [newYear] = await trx('anios_fiscales')
        .insert({
          anio: anioNum,
          descripcion: descripcion || `Ejercicio Fiscal ${anioNum}`,
          es_actual: Boolean(es_actual),
          activo: Boolean(activo),
          created_at: trx.fn.now(),
          updated_at: trx.fn.now()
        })
        .returning('*');

      if (autogenerarPeriodos) {
        await this._generarPeriodosTrx(trx, newYear.id, anioNum);
      }

      return newYear;
    });
  }

  static async updateAnio(id, { descripcion, activo, es_actual }) {
    return db.transaction(async (trx) => {
      const year = await trx('anios_fiscales').where('id', id).first();
      if (!year) throw new Error('Año fiscal no encontrado');

      if (es_actual) {
        await trx('anios_fiscales').update({ es_actual: false, updated_at: trx.fn.now() });
      }

      const updateData = { updated_at: trx.fn.now() };
      if (descripcion !== undefined) updateData.descripcion = descripcion;
      if (activo !== undefined) updateData.activo = Boolean(activo);
      if (es_actual !== undefined) updateData.es_actual = Boolean(es_actual);

      const [updated] = await trx('anios_fiscales')
        .where('id', id)
        .update(updateData)
        .returning('*');

      return updated;
    });
  }

  static async deleteAnio(id) {
    const year = await db('anios_fiscales').where('id', id).first();
    if (!year) throw new Error('Año fiscal no encontrado');
    if (year.es_actual) {
      throw new Error('No es posible eliminar el año fiscal marcado actualmente como activo.');
    }

    return db('anios_fiscales').where('id', id).del();
  }

  static async generarPeriodosParaAnio(anioNum) {
    const year = await this.getAnioByNumero(anioNum);
    if (!year) throw new Error(`El año ${anioNum} no está registrado en el sistema.`);

    return db.transaction(async (trx) => {
      return this._generarPeriodosTrx(trx, year.id, year.anio);
    });
  }

  static async _generarPeriodosTrx(trx, anioId, anioNum) {
    let creados = 0;
    for (let m = 1; m <= 12; m++) {
      const mm = String(m).padStart(2, '0');
      const codigo = `${anioNum}-${mm}`;
      const existing = await trx('periodos_fiscales').where('codigo', codigo).first();
      if (!existing) {
        const lastDay = new Date(anioNum, m, 0).getDate();
        await trx('periodos_fiscales').insert({
          anio_id: anioId,
          anio: anioNum,
          mes: m,
          codigo,
          nombre: `${MESES_NOMBRES[m - 1]} ${anioNum}`,
          estado: 'ABIERTO',
          es_actual: false,
          fecha_inicio: `${anioNum}-${mm}-01`,
          fecha_fin: `${anioNum}-${mm}-${String(lastDay).padStart(2, '0')}`,
          activo: true,
          created_at: trx.fn.now(),
          updated_at: trx.fn.now()
        });
        creados++;
      }
    }
    return { anio: anioNum, creados };
  }

  // ==========================================
  // GESTIÓN DE PERIODOS FISCALES
  // ==========================================
  static async getPeriodos({ anio, estado, soloActivos } = {}) {
    let query = db('periodos_fiscales as p')
      .leftJoin('anios_fiscales as a', 'a.id', 'p.anio_id')
      .select(
        'p.id',
        'p.anio_id',
        'p.anio',
        'p.mes',
        'p.codigo',
        'p.nombre',
        'p.estado',
        'p.es_actual',
        'p.fecha_inicio',
        'p.fecha_fin',
        'p.activo',
        'p.created_at',
        'p.updated_at',
        'a.descripcion as anio_descripcion'
      );

    if (anio) {
      query = query.where('p.anio', parseInt(anio, 10));
    }
    if (estado) {
      query = query.where('p.estado', estado.toUpperCase());
    }
    if (soloActivos) {
      query = query.where('p.activo', true);
    }

    return query.orderBy('p.anio', 'desc').orderBy('p.mes', 'desc');
  }

  static async getPeriodoById(id) {
    return db('periodos_fiscales').where('id', id).first();
  }

  static async getPeriodoByCodigo(codigo) {
    return db('periodos_fiscales').where('codigo', codigo).first();
  }

  static async getPeriodoActual() {
    const actual = await db('periodos_fiscales').where('es_actual', true).first();
    if (actual) return actual;

    // Fallback: el más reciente
    return db('periodos_fiscales').orderBy('anio', 'desc').orderBy('mes', 'desc').first();
  }

  static async createPeriodo({ anio, mes, codigo, nombre, estado = 'ABIERTO', es_actual = false, fecha_inicio, fecha_fin, activo = true }) {
    const anioNum = parseInt(anio, 10);
    const mesNum = parseInt(mes, 10);
    const cod = codigo || `${anioNum}-${String(mesNum).padStart(2, '0')}`;
    const nom = nombre || `${MESES_NOMBRES[mesNum - 1] || 'Periodo'} ${anioNum}`;

    const existing = await this.getPeriodoByCodigo(cod);
    if (existing) {
      throw new Error(`El periodo con código ${cod} ya existe en el sistema.`);
    }

    // Buscar anio_id si existe
    const yearRow = await this.getAnioByNumero(anioNum);
    const anioId = yearRow ? yearRow.id : null;

    return db.transaction(async (trx) => {
      if (es_actual) {
        await trx('periodos_fiscales').update({ es_actual: false, updated_at: trx.fn.now() });
        if (yearRow) {
          await trx('anios_fiscales').update({ es_actual: false, updated_at: trx.fn.now() });
          await trx('anios_fiscales').where('id', yearRow.id).update({ es_actual: true, updated_at: trx.fn.now() });
        }
      }

      const [newPeriodo] = await trx('periodos_fiscales')
        .insert({
          anio_id: anioId,
          anio: anioNum,
          mes: mesNum,
          codigo: cod,
          nombre: nom,
          estado: estado || 'ABIERTO',
          es_actual: Boolean(es_actual),
          fecha_inicio: fecha_inicio || null,
          fecha_fin: fecha_fin || null,
          activo: Boolean(activo),
          created_at: trx.fn.now(),
          updated_at: trx.fn.now()
        })
        .returning('*');

      return newPeriodo;
    });
  }

  static async updatePeriodo(id, { nombre, estado, fecha_inicio, fecha_fin, activo }) {
    const updateData = { updated_at: db.fn.now() };
    if (nombre !== undefined) updateData.nombre = nombre;
    if (estado !== undefined) updateData.estado = estado;
    if (fecha_inicio !== undefined) updateData.fecha_inicio = fecha_inicio;
    if (fecha_fin !== undefined) updateData.fecha_fin = fecha_fin;
    if (activo !== undefined) updateData.activo = Boolean(activo);

    const [updated] = await db('periodos_fiscales')
      .where('id', id)
      .update(updateData)
      .returning('*');

    if (!updated) throw new Error('Periodo fiscal no encontrado');
    return updated;
  }

  /**
   * Establece un periodo como el "Actual" del sistema de forma atómica.
   * Desmarca todos los demás y sincroniza el año correspondiente.
   */
  static async setPeriodoActual(id) {
    return db.transaction(async (trx) => {
      const periodo = await trx('periodos_fiscales').where('id', id).first();
      if (!periodo) throw new Error('Periodo fiscal no encontrado');

      // 1. Desmarcar todos los periodos
      await trx('periodos_fiscales').update({ es_actual: false, updated_at: trx.fn.now() });

      // 2. Marcar el periodo seleccionado
      const [updated] = await trx('periodos_fiscales')
        .where('id', id)
        .update({ es_actual: true, updated_at: trx.fn.now() })
        .returning('*');

      // 3. Sincronizar el año actual
      await trx('anios_fiscales').update({ es_actual: false, updated_at: trx.fn.now() });
      await trx('anios_fiscales').where('anio', periodo.anio).update({ es_actual: true, updated_at: trx.fn.now() });

      return updated;
    });
  }

  static async deletePeriodo(id) {
    const periodo = await db('periodos_fiscales').where('id', id).first();
    if (!periodo) throw new Error('Periodo fiscal no encontrado');
    if (periodo.es_actual) {
      throw new Error('No es posible eliminar el periodo que está actualmente activo en el sistema.');
    }

    return db('periodos_fiscales').where('id', id).del();
  }
}
