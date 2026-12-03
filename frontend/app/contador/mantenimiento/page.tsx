"use client";

import { useState, useEffect, useMemo } from "react";
import {
  SlidersHorizontal,
  Calendar,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Plus,
  RefreshCw,
  Clock,
  Star,
  Edit2,
  Trash2,
  Lock,
  Unlock,
  Check,
  Search,
  CalendarCog,
  Database,
  ArrowRight,
  Info
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { useContador } from "@/context/ContadorContext";
import { api, AnioFiscal, PeriodoFiscal } from "@/lib/api";

const MESES_NOMBRES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Setiembre", "Octubre", "Noviembre", "Diciembre"
];

export default function MantenimientoPage() {
  const { periodoFiscalActivo, establecerPeriodoActual } = useContador();

  // Estados principales
  const [anios, setAnios] = useState<AnioFiscal[]>([]);
  const [periodos, setPeriodos] = useState<PeriodoFiscal[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"periodos" | "anios">("periodos");

  // Filtros
  const [filtroAnio, setFiltroAnio] = useState<string>("TODOS");
  const [filtroEstado, setFiltroEstado] = useState<string>("TODOS");
  const [filtroBusqueda, setFiltroBusqueda] = useState<string>("");

  // Feedback UI
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal Nuevo Periodo
  const [modalPeriodoOpen, setModalPeriodoOpen] = useState(false);
  const [periodoForm, setPeriodoForm] = useState({
    anio: new Date().getFullYear(),
    mes: 1,
    codigo: "",
    nombre: "",
    estado: "ABIERTO" as "ABIERTO" | "CERRADO",
    es_actual: false,
    fecha_inicio: "",
    fecha_fin: ""
  });

  // Modal Editar Periodo
  const [modalEditPeriodoOpen, setModalEditPeriodoOpen] = useState(false);
  const [editingPeriodo, setEditingPeriodo] = useState<PeriodoFiscal | null>(null);

  // Modal Nuevo Año Fiscal
  const [modalAnioOpen, setModalAnioOpen] = useState(false);
  const [anioForm, setAnioForm] = useState({
    anio: new Date().getFullYear() + 1,
    descripcion: "",
    autogenerarPeriodos: true,
    es_actual: false
  });

  const notify = (msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setTimeout(() => setErrorMsg(null), 5000);
    } else {
      setSuccessMsg(msg);
      setTimeout(() => setSuccessMsg(null), 4500);
    }
  };

  const cargarDatos = async () => {
    setLoading(true);
    try {
      const [aniosRes, periodosRes] = await Promise.all([
        api.getAniosFiscales(),
        api.getPeriodosFiscales()
      ]);

      if (aniosRes?.anios) setAnios(aniosRes.anios);
      if (periodosRes?.periodos) setPeriodos(periodosRes.periodos);
    } catch (err: any) {
      notify(err.message || "Error al cargar datos maestros", true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  // Encontrar el periodo actual activo
  const periodoActual = useMemo(() => {
    return periodos.find((p) => p.es_actual) || periodos[0] || null;
  }, [periodos]);

  // Encontrar el año actual activo
  const anioActual = useMemo(() => {
    return anios.find((a) => a.es_actual) || anios[0] || null;
  }, [anios]);

  // Filtrado de periodos
  const periodosFiltrados = useMemo(() => {
    return periodos.filter((p) => {
      const matchAnio = filtroAnio === "TODOS" || String(p.anio) === filtroAnio;
      const matchEstado = filtroEstado === "TODOS" || p.estado === filtroEstado;
      const term = filtroBusqueda.trim().toLowerCase();
      const matchSearch =
        !term ||
        p.codigo.toLowerCase().includes(term) ||
        p.nombre.toLowerCase().includes(term);
      return matchAnio && matchEstado && matchSearch;
    });
  }, [periodos, filtroAnio, filtroEstado, filtroBusqueda]);

  // ==========================================
  // HANDLERS: FIJAR PERIODO ACTUAL
  // ==========================================
  const handleSetPeriodoActual = async (periodo: PeriodoFiscal) => {
    if (periodo.es_actual) return;
    setActionLoading(`actual-${periodo.id}`);
    try {
      await establecerPeriodoActual(periodo.id);
      notify(`Periodo ${periodo.nombre} (${periodo.codigo}) fijado como el actual del sistema.`);
      await cargarDatos();
    } catch (err: any) {
      notify(err.message || "Error al fijar periodo como actual", true);
    } finally {
      setActionLoading(null);
    }
  };

  // Toggle de Estado ABIERTO / CERRADO
  const handleToggleEstadoPeriodo = async (periodo: PeriodoFiscal) => {
    const nuevoEstado = periodo.estado === "ABIERTO" ? "CERRADO" : "ABIERTO";
    setActionLoading(`toggle-${periodo.id}`);
    try {
      await api.updatePeriodoFiscal(periodo.id, { estado: nuevoEstado });
      notify(`Periodo ${periodo.codigo} actualizado a ${nuevoEstado}.`);
      await cargarDatos();
    } catch (err: any) {
      notify(err.message || "Error al actualizar estado del periodo", true);
    } finally {
      setActionLoading(null);
    }
  };

  // ==========================================
  // CREACIÓN DE PERIODO
  // ==========================================
  const handleOpenNuevoPeriodo = () => {
    const year = anioActual?.anio || new Date().getFullYear();
    const nextMes = 1;
    const mm = String(nextMes).padStart(2, "0");
    const lastDay = new Date(year, nextMes, 0).getDate();
    setPeriodoForm({
      anio: year,
      mes: nextMes,
      codigo: `${year}-${mm}`,
      nombre: `${MESES_NOMBRES[nextMes - 1]} ${year}`,
      estado: "ABIERTO",
      es_actual: false,
      fecha_inicio: `${year}-${mm}-01`,
      fecha_fin: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`
    });
    setModalPeriodoOpen(true);
  };

  const handlePeriodoFormChange = (campo: string, valor: any) => {
    setPeriodoForm((prev) => {
      const updated = { ...prev, [campo]: valor };
      if (campo === "anio" || campo === "mes") {
        const y = Number(campo === "anio" ? valor : prev.anio);
        const m = Number(campo === "mes" ? valor : prev.mes);
        const mm = String(m).padStart(2, "0");
        const lastDay = new Date(y, m, 0).getDate();
        updated.codigo = `${y}-${mm}`;
        updated.nombre = `${MESES_NOMBRES[m - 1] || "Mes"} ${y}`;
        updated.fecha_inicio = `${y}-${mm}-01`;
        updated.fecha_fin = `${y}-${mm}-${String(lastDay).padStart(2, "0")}`;
      }
      return updated;
    });
  };

  const handleGuardarNuevoPeriodo = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading("guardar-periodo");
    try {
      const res = await api.createPeriodoFiscal(periodoForm);
      notify(res.message || "Periodo creado exitosamente.");
      setModalPeriodoOpen(false);
      await cargarDatos();
    } catch (err: any) {
      notify(err.message || "Error al crear periodo", true);
    } finally {
      setActionLoading(null);
    }
  };

  // ==========================================
  // EDICIÓN DE PERIODO
  // ==========================================
  const handleOpenEditPeriodo = (periodo: PeriodoFiscal) => {
    setEditingPeriodo(periodo);
    setModalEditPeriodoOpen(true);
  };

  const handleGuardarEditPeriodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPeriodo) return;
    setActionLoading("edit-periodo");
    try {
      await api.updatePeriodoFiscal(editingPeriodo.id, {
        nombre: editingPeriodo.nombre,
        estado: editingPeriodo.estado,
        fecha_inicio: editingPeriodo.fecha_inicio ? String(editingPeriodo.fecha_inicio).slice(0, 10) : undefined,
        fecha_fin: editingPeriodo.fecha_fin ? String(editingPeriodo.fecha_fin).slice(0, 10) : undefined
      });
      notify("Periodo actualizado correctamente.");
      setModalEditPeriodoOpen(false);
      await cargarDatos();
    } catch (err: any) {
      notify(err.message || "Error al actualizar periodo", true);
    } finally {
      setActionLoading(null);
    }
  };

  // ==========================================
  // CREACIÓN DE AÑO FISCAL
  // ==========================================
  const handleOpenNuevoAnio = () => {
    const maxYear = anios.length > 0 ? Math.max(...anios.map((a) => a.anio)) + 1 : new Date().getFullYear();
    setAnioForm({
      anio: maxYear,
      descripcion: `Ejercicio Fiscal ${maxYear}`,
      autogenerarPeriodos: true,
      es_actual: false
    });
    setModalAnioOpen(true);
  };

  const handleGuardarNuevoAnio = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading("guardar-anio");
    try {
      const res = await api.createAnioFiscal(anioForm);
      notify(res.message || "Año fiscal registrado.");
      setModalAnioOpen(false);
      await cargarDatos();
    } catch (err: any) {
      notify(err.message || "Error al crear año fiscal", true);
    } finally {
      setActionLoading(null);
    }
  };

  const handleGenerarMesesAnio = async (anioNum: number) => {
    setActionLoading(`generar-${anioNum}`);
    try {
      const res = await api.generarPeriodosAnio(anioNum);
      notify(res.message || "Periodos generados correctamente.");
      await cargarDatos();
    } catch (err: any) {
      notify(err.message || "Error al generar periodos", true);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteAnio = async (anio: AnioFiscal) => {
    if (!confirm(`¿Está seguro de eliminar el ejercicio fiscal ${anio.anio} y todos sus periodos asociados?`)) return;
    setActionLoading(`delete-anio-${anio.id}`);
    try {
      await api.deleteAnioFiscal(anio.id);
      notify(`Año fiscal ${anio.anio} eliminado.`);
      await cargarDatos();
    } catch (err: any) {
      notify(err.message || "No se pudo eliminar el año fiscal", true);
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="flex-1 space-y-6 max-w-7xl mx-auto animate-in fade-in duration-300">
      {/* MENSAJES DE FEEDBACK */}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{errorMsg}</span>
        </div>
      )}

      {/* CABECERA PRINCIPAL */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5 tracking-tight">
            <SlidersHorizontal className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            Mantenimiento del Sistema
          </h1>
        </div>
      </div>

      {/* PESTAÑAS PRINCIPALES */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab("periodos")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${activeTab === "periodos"
            ? "bg-blue-600 text-white shadow-xs"
            : "text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
            }`}
        >
          Periodos ({periodosFiltrados.length})
        </button>
        <button
          onClick={() => setActiveTab("anios")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${activeTab === "anios"
            ? "bg-blue-600 text-white shadow-xs"
            : "text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
            }`}
        >
          Años ({anios.length})
        </button>
      </div>

      {/* ======================================================== */}
      {/* VISTA 1: PERIODOS FISCALES                               */}
      {/* ======================================================== */}
      {activeTab === "periodos" && (
        <Card className="border-slate-200/80 dark:border-slate-800">
          <CardHeader className="pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Periodos Fiscales
            </CardTitle>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={cargarDatos}
                disabled={loading}
                className="gap-1.5 text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                Actualizar
              </Button>
              <Button
                size="sm"
                onClick={handleOpenNuevoPeriodo}
                className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 text-xs shadow-xs"
              >
                <Plus className="w-4 h-4" />
                Nuevo Periodo
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 pt-0 space-y-4">
            {/* BARRA DE FILTROS */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Año:</Label>
                  <select
                    value={filtroAnio}
                    onChange={(e) => setFiltroAnio(e.target.value)}
                    className="text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium"
                  >
                    <option value="TODOS">Todos los Años</option>
                    {anios.map((a) => (
                      <option key={a.id} value={String(a.anio)}>
                        {a.anio} {a.es_actual ? "(Vigente)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <Label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Estado:</Label>
                  <select
                    value={filtroEstado}
                    onChange={(e) => setFiltroEstado(e.target.value)}
                    className="text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-medium"
                  >
                    <option value="TODOS">Todos los Estados</option>
                    <option value="ABIERTO">Abiertos</option>
                    <option value="CERRADO">Cerrados</option>
                  </select>
                </div>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Buscar periodo o código..."
                  value={filtroBusqueda}
                  onChange={(e) => setFiltroBusqueda(e.target.value)}
                  className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            {/* TABLA DE PERIODOS */}
            <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 uppercase font-black text-[11px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Nombre del Periodo</th>
                    <th className="py-3 px-4">Ejercicio</th>
                    <th className="py-3 px-4">Vigencia / Rango</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-center">Periodo Actual</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {periodosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-500">
                        No se encontraron periodos fiscales con los filtros seleccionados.
                      </td>
                    </tr>
                  ) : (
                    periodosFiltrados.map((p) => {
                      const isActual = p.es_actual;
                      return (
                        <tr
                          key={p.id}
                          className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${isActual
                            ? "bg-blue-50/50 dark:bg-blue-950/20 font-semibold"
                            : ""
                            }`}
                        >
                          {/* Código */}
                          <td className="py-3 px-4">
                            <span
                              className={`font-mono text-xs px-2 py-0.5 rounded font-bold ${isActual
                                ? "bg-blue-600 text-white shadow-xs"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                                }`}
                            >
                              {p.codigo}
                            </span>
                          </td>

                          {/* Nombre */}
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                            {p.nombre}
                          </td>

                          {/* Año y Mes */}
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                            Año {p.anio} • Mes {String(p.mes).padStart(2, "0")}
                          </td>

                          {/* Rango Fechas */}
                          <td className="py-3 px-4 text-slate-500 text-[11px]">
                            {p.fecha_inicio && p.fecha_fin ? (
                              <span>
                                {String(p.fecha_inicio).slice(0, 10)} al{" "}
                                {String(p.fecha_fin).slice(0, 10)}
                              </span>
                            ) : (
                              <span className="italic text-slate-400">Mes completo</span>
                            )}
                          </td>

                          {/* Estado */}
                          <td className="py-3 px-4">
                            <button
                              onClick={() => handleToggleEstadoPeriodo(p)}
                              title="Haga clic para alternar estado"
                              disabled={actionLoading === `toggle-${p.id}`}
                              className="group inline-flex items-center gap-1.5 focus:outline-hidden"
                            >
                              <Badge
                                variant="outline"
                                className={`text-[10px] uppercase font-bold cursor-pointer transition-all group-hover:scale-105 ${p.estado === "ABIERTO"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400"
                                  }`}
                              >
                                {p.estado}
                              </Badge>
                            </button>
                          </td>

                          {/* Es Actual / Botón fijar */}
                          <td className="py-3 px-4 text-center">
                            {isActual ? (
                              <Badge className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-black text-[11px] gap-1 px-2.5 py-1 shadow-xs animate-in zoom-in-95">
                                <Check className="w-3.5 h-3.5" />
                                Vigente
                              </Badge>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleSetPeriodoActual(p)}
                                disabled={actionLoading === `actual-${p.id}`}
                                className="h-7 text-[11px] font-semibold text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                              >
                                Seleccionar
                              </Button>
                            )}
                          </td>

                          {/* Acciones */}
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenEditPeriodo(p)}
                                className="h-7 w-7 p-0 text-slate-600 hover:text-blue-600"
                                title="Editar Periodo"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ======================================================== */}
      {/* VISTA 2: AÑOS FISCALES                                   */}
      {/* ======================================================== */}
      {activeTab === "anios" && (
        <Card className="border-slate-200/80 dark:border-slate-800">
          <CardHeader className="pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Años Fiscales
              </CardTitle>
            </div>

            <Button
              size="sm"
              onClick={handleOpenNuevoAnio}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 text-xs shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Nuevo Año Fiscal
            </Button>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 pt-0">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {anios.map((a) => {
                const totalPeriodos = periodos.filter((p) => p.anio === a.anio).length;
                return (
                  <div
                    key={a.id}
                    className={`p-4 rounded-xl border transition-all ${a.es_actual
                      ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800 shadow-xs ring-1 ring-emerald-500/20"
                      : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800"
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                            {a.anio}
                          </span>
                          {a.es_actual && (
                            <Badge className="bg-emerald-600 text-white text-[10px] gap-1">
                              <Check className="w-3 h-3" /> VIGENTE
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 font-medium">
                          {a.descripcion || `Ejercicio Fiscal ${a.anio}`}
                        </p>
                      </div>

                      <Badge
                        variant="outline"
                        className={
                          a.activo
                            ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 text-[10px]"
                            : "bg-slate-100 text-slate-500 text-[10px]"
                        }
                      >
                        {a.activo ? "Activo" : "Inactivo"}
                      </Badge>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        Periodos generados:{" "}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {totalPeriodos} de 12
                        </strong>
                      </span>

                      {totalPeriodos < 12 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleGenerarMesesAnio(a.anio)}
                          disabled={actionLoading === `generar-${a.anio}`}
                          className="h-7 text-[11px] text-emerald-700 dark:text-emerald-300 border-emerald-300 hover:bg-emerald-50"
                        >
                          <CalendarCog className="w-3 h-3" />
                          Generar 12 Meses
                        </Button>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-2">
                      {!a.es_actual && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteAnio(a)}
                          disabled={actionLoading === `delete-anio-${a.id}`}
                          className="h-7 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Eliminar
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ======================================================== */}
      {/* MODAL: NUEVO PERIODO FISCAL                              */}
      {/* ======================================================== */}
      <Dialog open={modalPeriodoOpen} onOpenChange={setModalPeriodoOpen}>
        <DialogContent className="max-w-md">
          <form onSubmit={handleGuardarNuevoPeriodo}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" />
                Registrar Nuevo Periodo Fiscal
              </DialogTitle>
              <DialogDescription className="text-xs">
                Cree un periodo contable y defina su vigencia y estado.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Año Fiscal</Label>
                  <select
                    value={periodoForm.anio}
                    onChange={(e) => handlePeriodoFormChange("anio", Number(e.target.value))}
                    className="w-full text-xs rounded-lg p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {anios.map((a) => (
                      <option key={a.id} value={a.anio}>
                        {a.anio}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Mes</Label>
                  <select
                    value={periodoForm.mes}
                    onChange={(e) => handlePeriodoFormChange("mes", Number(e.target.value))}
                    className="w-full text-xs rounded-lg p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {MESES_NOMBRES.map((nom, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {idx + 1} - {nom}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Código del Periodo</Label>
                  <Input
                    type="text"
                    required
                    value={periodoForm.codigo}
                    onChange={(e) => handlePeriodoFormChange("codigo", e.target.value)}
                    placeholder="2026-08"
                    className="font-mono text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Estado Inicial</Label>
                  <select
                    value={periodoForm.estado}
                    onChange={(e) => handlePeriodoFormChange("estado", e.target.value)}
                    className="w-full text-xs rounded-lg p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="ABIERTO">ABIERTO</option>
                    <option value="CERRADO">CERRADO</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Nombre Descriptivo</Label>
                <Input
                  type="text"
                  required
                  value={periodoForm.nombre}
                  onChange={(e) => handlePeriodoFormChange("nombre", e.target.value)}
                  placeholder="Agosto 2026"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Fecha Inicio</Label>
                  <Input
                    type="date"
                    value={periodoForm.fecha_inicio}
                    onChange={(e) => handlePeriodoFormChange("fecha_inicio", e.target.value)}
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Fecha Fin</Label>
                  <Input
                    type="date"
                    value={periodoForm.fecha_fin}
                    onChange={(e) => handlePeriodoFormChange("fecha_fin", e.target.value)}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  id="chk_actual"
                  checked={periodoForm.es_actual}
                  onChange={(e) => handlePeriodoFormChange("es_actual", e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <Label htmlFor="chk_actual" className="text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                  Establecer como el <strong>Periodo Actual del Sistema</strong> inmediatamente
                </Label>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setModalPeriodoOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={actionLoading === "guardar-periodo"}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                Guardar Periodo
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ======================================================== */}
      {/* MODAL: EDITAR PERIODO FISCAL                             */}
      {/* ======================================================== */}
      <Dialog open={modalEditPeriodoOpen} onOpenChange={setModalEditPeriodoOpen}>
        <DialogContent className="max-w-md">
          {editingPeriodo && (
            <form onSubmit={handleGuardarEditPeriodo}>
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <Edit2 className="w-4 h-4 text-blue-600" />
                  Editar Periodo: {editingPeriodo.codigo}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Modifique la información o estado del periodo.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-4 text-xs">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Nombre del Periodo</Label>
                  <Input
                    type="text"
                    required
                    value={editingPeriodo.nombre}
                    onChange={(e) =>
                      setEditingPeriodo({ ...editingPeriodo, nombre: e.target.value })
                    }
                    className="text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Estado Operativo</Label>
                  <select
                    value={editingPeriodo.estado}
                    onChange={(e) =>
                      setEditingPeriodo({
                        ...editingPeriodo,
                        estado: e.target.value as "ABIERTO" | "CERRADO"
                      })
                    }
                    className="w-full text-xs rounded-lg p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="ABIERTO">ABIERTO</option>
                    <option value="CERRADO">CERRADO</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Fecha Inicio</Label>
                    <Input
                      type="date"
                      value={
                        editingPeriodo.fecha_inicio
                          ? String(editingPeriodo.fecha_inicio).slice(0, 10)
                          : ""
                      }
                      onChange={(e) =>
                        setEditingPeriodo({ ...editingPeriodo, fecha_inicio: e.target.value })
                      }
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Fecha Fin</Label>
                    <Input
                      type="date"
                      value={
                        editingPeriodo.fecha_fin
                          ? String(editingPeriodo.fecha_fin).slice(0, 10)
                          : ""
                      }
                      onChange={(e) =>
                        setEditingPeriodo({ ...editingPeriodo, fecha_fin: e.target.value })
                      }
                      className="text-xs"
                    />
                  </div>
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalEditPeriodoOpen(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={actionLoading === "edit-periodo"}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Actualizar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ======================================================== */}
      {/* MODAL: NUEVO AÑO FISCAL                                  */}
      {/* ======================================================== */}
      <Dialog open={modalAnioOpen} onOpenChange={setModalAnioOpen}>
        <DialogContent className="max-w-md">
          <form onSubmit={handleGuardarNuevoAnio}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                Registrar Nuevo Año Fiscal
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-3 py-4 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Año</Label>
                <Input
                  type="number"
                  required
                  min={2020}
                  max={2040}
                  value={anioForm.anio}
                  onChange={(e) =>
                    setAnioForm({
                      ...anioForm,
                      anio: Number(e.target.value),
                      descripcion: `Ejercicio Fiscal ${e.target.value}`
                    })
                  }
                  className="font-mono text-sm"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Descripción</Label>
                <Input
                  type="text"
                  required
                  value={anioForm.descripcion}
                  onChange={(e) => setAnioForm({ ...anioForm, descripcion: e.target.value })}
                  placeholder="Ejercicio Fiscal 2027"
                  className="text-xs"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="chk_auto_periodos"
                    checked={anioForm.autogenerarPeriodos}
                    onChange={(e) =>
                      setAnioForm({ ...anioForm, autogenerarPeriodos: e.target.checked })
                    }
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <Label
                    htmlFor="chk_auto_periodos"
                    className="text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Generar <strong>12 periodos mensuales</strong> (Enero a Diciembre)
                  </Label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="chk_anio_actual"
                    checked={anioForm.es_actual}
                    onChange={(e) => setAnioForm({ ...anioForm, es_actual: e.target.checked })}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <Label
                    htmlFor="chk_anio_actual"
                    className="text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Marcar como el <strong>Año Fiscal Vigente</strong>
                  </Label>
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setModalAnioOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={actionLoading === "guardar-anio"}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Crear Año Fiscal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
