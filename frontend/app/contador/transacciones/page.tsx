"use client";

import { useState, useEffect } from "react";
import {
  FileCheck2,
  Search,
  Eye,
  Send,
  CheckCircle2,
  Plus,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useContador } from "@/context/ContadorContext";
import { api } from "@/lib/api";

export default function ContadorTransaccionesPage() {
  const {
    clientes,
    periodosFiscales,
    periodoFiscalActivo,
    loading,
    selectedClienteId,
    setSelectedClienteId,
    selectedEstado,
    setSelectedEstado,
    searchTerm,
    setSearchTerm,
    transaccionesFiltradas,
    loadAllData,
    abrirModalSolicitarTrx,
    abrirModalEvaluar,
    abrirVisor,
    renderBadgeEstado
  } = useContador();

  const [modalCrearOpen, setModalCrearOpen] = useState(false);
  const [creando, setCreando] = useState(false);
  const [errorCrear, setErrorCrear] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [formClienteId, setFormClienteId] = useState<string>("");
  const [formPeriodo, setFormPeriodo] = useState<string>(periodoFiscalActivo || "");
  const [formTipoOperacion, setFormTipoOperacion] = useState<string>("COMPRA");
  const [formComprobanteTipo, setFormComprobanteTipo] = useState<string>("FACTURA");
  const [formNumeroComprobante, setFormNumeroComprobante] = useState<string>("");
  const [formFechaEmision, setFormFechaEmision] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [formEmisorRuc, setFormEmisorRuc] = useState<string>("");
  const [formEmisorRazon, setFormEmisorRazon] = useState<string>("");
  const [formMoneda, setFormMoneda] = useState<string>("PEN");
  const [formMontoTotal, setFormMontoTotal] = useState<string>("");
  const [formObservaciones, setFormObservaciones] = useState<string>("");

  useEffect(() => {
    if (periodoFiscalActivo && !formPeriodo) {
      setFormPeriodo(periodoFiscalActivo);
    }
  }, [periodoFiscalActivo, formPeriodo]);

  const abrirModalNuevoDocumento = () => {
    setErrorCrear(null);
    const clienteInicial =
      selectedClienteId !== "TODOS"
        ? String(selectedClienteId)
        : clientes[0]?.id
          ? String(clientes[0].id)
          : "";
    setFormClienteId(clienteInicial);
    setFormPeriodo(periodoFiscalActivo || periodosFiscales[0]?.codigo || new Date().toISOString().slice(0, 7));
    setFormTipoOperacion("COMPRA");
    setFormComprobanteTipo("FACTURA");
    setFormNumeroComprobante("");
    setFormFechaEmision(new Date().toISOString().slice(0, 10));
    setFormEmisorRuc("");
    setFormEmisorRazon("");
    setFormMoneda("PEN");
    setFormMontoTotal("");
    setFormObservaciones("");
    setModalCrearOpen(true);
  };

  const handleCrearDocumento = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorCrear(null);
    if (!formClienteId) {
      setErrorCrear("Seleccione un cliente.");
      return;
    }
    if (!formNumeroComprobante.trim()) {
      setErrorCrear("Ingrese el número de comprobante o documento.");
      return;
    }
    const monto = Number(formMontoTotal);
    if (!Number.isFinite(monto) || monto < 0) {
      setErrorCrear("Ingrese un monto total válido.");
      return;
    }

    setCreando(true);
    try {
      const res = await api.createTransaccion({
        cliente_id: Number(formClienteId),
        periodo: formPeriodo,
        tipo_operacion: formTipoOperacion,
        comprobante_tipo: formComprobanteTipo,
        numero_comprobante: formNumeroComprobante.trim(),
        emisor_ruc: formEmisorRuc.trim() || undefined,
        emisor_razon_social: formEmisorRazon.trim() || undefined,
        fecha_emision: formFechaEmision,
        moneda: formMoneda,
        monto_total: monto,
        observaciones: formObservaciones.trim() || undefined,
      });
      setModalCrearOpen(false);
      setSuccessMsg(res.message || "Registro de documento creado. El cliente ya puede subir su adjunto.");
      setTimeout(() => setSuccessMsg(null), 5000);
      await loadAllData();
    } catch (err: any) {
      setErrorCrear(err.message || "Error al crear el registro de documento");
    } finally {
      setCreando(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20 text-xs text-slate-500">
        Cargando matriz de sustentos...
      </div>
    );
  }

  return (
    <div>
      <div className="space-y-6 max-w-7xl mx-auto animate-fade-in">
        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 flex items-center gap-2 text-xs font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
        <Card className="bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 shadow-xs rounded-xl overflow-hidden">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <FileCheck2 className="h-5 w-5 text-blue-600" />
                  Documentos
                </CardTitle>
              </div>

              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs font-mono">
                  {transaccionesFiltradas.length} documentos filtrados
                </Badge>
                <Button
                  size="sm"
                  onClick={abrirModalNuevoDocumento}
                  className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 font-semibold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo Documento
                </Button>
              </div>
            </div>

            {/* Filtros de la Matriz */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3">
              <div className="relative sm:col-span-2">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Buscar por comprobante, cliente, RUC o emisor..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 text-xs h-9"
                />
              </div>

              <div>
                <select
                  value={selectedClienteId}
                  onChange={(e) => setSelectedClienteId(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="TODOS">Todos los Clientes MYPE</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.razon_social} ({c.ruc})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  value={selectedEstado}
                  onChange={(e) => setSelectedEstado(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="TODOS">Todos los Estados</option>
                  <option value="INFORMACION_INCOMPLETA">Falta Sustento</option>
                  <option value="SUSTENTO_RECIBIDO">Sustento Recibido</option>
                  <option value="VALIDADO">Validado Conforme</option>
                  <option value="RECHAZADO">Rechazado (Obs.)</option>
                </select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 font-semibold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="p-3">Periodo / Fecha</th>
                    <th className="p-3">Cliente</th>
                    <th className="p-3">Tipo & N° Comprobante</th>
                    <th className="p-3">Emisor / Proveedor</th>
                    <th className="p-3 text-right">Monto Total</th>
                    <th className="p-3 text-center">Estado Sustento</th>
                    <th className="p-3">Observación</th>
                    <th className="p-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {transaccionesFiltradas.map((trx) => (
                    <tr
                      key={trx.id}
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${trx.estado_sustento === "RECHAZADO" ? "bg-red-50/30 dark:bg-red-950/15" : ""
                        }`}
                    >
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{trx.periodo}</div>
                        <div className="text-[11px] text-slate-500">{trx.fecha_emision}</div>
                      </td>
                      <td className="p-3 font-semibold text-slate-800 dark:text-slate-200 max-w-[140px] truncate" title={trx.cliente_razon_social}>
                        {trx.cliente_razon_social}
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {trx.comprobante_tipo} {trx.numero_comprobante}
                        </div>
                        {trx.requiere_bancarizacion === 1 && (
                          <Badge variant="outline" className="text-[9px] text-red-600 border-red-300 bg-red-50 dark:bg-red-950/30 mt-0.5">
                            Bancarización (Ley 30730)
                          </Badge>
                        )}
                      </td>
                      <td className="p-3 max-w-[150px] truncate text-slate-700 dark:text-slate-300">
                        {trx.emisor_razon_social}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        S/ {trx.monto_total.toFixed(2)}
                      </td>
                      <td className="p-3 text-center">
                        {renderBadgeEstado(trx.estado_sustento)}
                      </td>
                      <td className="p-3 max-w-[150px] truncate text-[11px] text-slate-500">
                        {trx.observaciones || "-"}
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {trx.ultimo_documento_id && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => abrirVisor(trx.ultimo_documento_id!, trx.ultimo_documento_nombre || "sustento")}
                              className="h-7 px-2 text-[11px] gap-1 cursor-pointer"
                              title="Ver documento adjunto"
                            >
                              <Eye className="h-3 w-3" /> Ver
                            </Button>
                          )}
                          <Button
                            size="sm"
                            onClick={() => abrirModalEvaluar(trx)}
                            className="h-7 px-2 text-[11px] bg-slate-800 hover:bg-slate-900 text-white gap-1 cursor-pointer"
                            title="Aprobar o rechazar sustento"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Evaluar
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => abrirModalSolicitarTrx(trx)}
                            className="h-7 px-2 text-[11px] bg-blue-600 hover:bg-blue-700 text-white gap-1 cursor-pointer"
                            title="Solicitar sustento al cliente por WhatsApp o Correo"
                          >
                            <Send className="h-3 w-3" /> Solicitar
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {transaccionesFiltradas.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400">
                        No se encontraron comprobantes con los filtros seleccionados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
      {modalCrearOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" />
                Nuevo Registro de Documento
              </h3>
              <button
                type="button"
                onClick={() => setModalCrearOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Se creará en estado <strong>Falta Sustento</strong> para que el cliente pueda adjuntar el archivo desde su portal.
            </p>

            {errorCrear && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                {errorCrear}
              </div>
            )}

            <form onSubmit={handleCrearDocumento} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Cliente MYPE *</Label>
                  <select
                    value={formClienteId}
                    onChange={(e) => setFormClienteId(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    required
                  >
                    <option value="">Seleccione cliente...</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.razon_social} ({c.ruc})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Periodo Fiscal *</Label>
                  {periodosFiscales.length > 0 ? (
                    <select
                      value={formPeriodo}
                      onChange={(e) => setFormPeriodo(e.target.value)}
                      className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                      required
                    >
                      {periodosFiscales.map((p) => (
                        <option key={p.codigo} value={p.codigo}>
                          {p.nombre} ({p.codigo})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      value={formPeriodo}
                      onChange={(e) => setFormPeriodo(e.target.value)}
                      placeholder="YYYY-MM"
                      className="h-9 text-xs"
                      required
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Operación</Label>
                  <select
                    value={formTipoOperacion}
                    onChange={(e) => setFormTipoOperacion(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="COMPRA">Compra</option>
                    <option value="GASTO_BANCARIZADO">Gasto Bancarizado</option>
                    <option value="SERVICIO">Servicio</option>
                    <option value="VENTA">Venta</option>
                    <option value="INGRESO">Ingreso</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Tipo Documento</Label>
                  <select
                    value={formComprobanteTipo}
                    onChange={(e) => setFormComprobanteTipo(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="FACTURA">Factura</option>
                    <option value="BOLETA">Boleta</option>
                    <option value="RECIBO_HONORARIOS">Recibo por Honorarios</option>
                    <option value="VOUCHER">Voucher / Constancia</option>
                    <option value="CONTRATO">Contrato / Sustento</option>
                    <option value="OTRO">Otro</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">N° Comprobante *</Label>
                  <Input
                    value={formNumeroComprobante}
                    onChange={(e) => setFormNumeroComprobante(e.target.value)}
                    placeholder="Ej: F001-0000123"
                    className="h-9 text-xs"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Fecha Emisión</Label>
                  <Input
                    type="date"
                    value={formFechaEmision}
                    onChange={(e) => setFormFechaEmision(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Moneda</Label>
                  <select
                    value={formMoneda}
                    onChange={(e) => setFormMoneda(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="PEN">PEN (S/)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Monto Total *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formMontoTotal}
                    onChange={(e) => setFormMontoTotal(e.target.value)}
                    placeholder="0.00"
                    className="h-9 text-xs"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">RUC Emisor / Proveedor</Label>
                  <Input
                    value={formEmisorRuc}
                    onChange={(e) => setFormEmisorRuc(e.target.value)}
                    placeholder="20123456789 (opcional)"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Razón Social Emisor</Label>
                  <Input
                    value={formEmisorRazon}
                    onChange={(e) => setFormEmisorRazon(e.target.value)}
                    placeholder="Nombre del proveedor (opcional)"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Indicaciones / Adjunto requerido</Label>
                <Input
                  value={formObservaciones}
                  onChange={(e) => setFormObservaciones(e.target.value)}
                  placeholder="Ej: Adjuntar factura PDF y voucher de pago"
                  className="h-9 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setModalCrearOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={creando}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                >
                  {creando ? "Guardando..." : "Crear Registro"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
