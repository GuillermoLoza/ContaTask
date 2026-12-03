"use client";

import { useState } from "react";
import {
  CreditCard,
  Copy,
  Check,
  UploadCloud,
  CheckCircle2,
  Clock,
  FileText,
  Download,
  AlertTriangle,
  Banknote,
  ExternalLink
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClientePortal } from "@/context/ClientePortalContext";
import { api, DeclaracionMensual } from "@/lib/api";

export default function TributosPortalClientePage() {
  const { clienteInfo, declaraciones, loading, recargarDeclaraciones } = useClientePortal();

  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [selectedDecl, setSelectedDecl] = useState<DeclaracionMensual | null>(null);
  const [archivoPago, setArchivoPago] = useState<File | null>(null);
  const [numeroOperacion, setNumeroOperacion] = useState("");
  const [bancoPago, setBancoPago] = useState("Pago.pe / VISA");
  const [montoPagado, setMontoPagado] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: "ok" | "err"; msg: string } | null>(null);

  const handleCopyNps = (id: number, nps: string) => {
    navigator.clipboard.writeText(nps);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const abrirSubidaPago = (decl: DeclaracionMensual) => {
    setSelectedDecl(decl);
    setArchivoPago(null);
    setNumeroOperacion(decl.numero_operacion_pago || "");
    setBancoPago(decl.banco_pago || "Pago.pe / Banca por Internet");
    setMontoPagado(String(decl.total_tributo_pagar ?? ""));
    setFeedback(null);
  };

  const handleEnviarComprobantePago = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDecl || !archivoPago) {
      setFeedback({ tipo: "err", msg: "Adjunte el comprobante o voucher de pago (PDF, JPG o PNG)." });
      return;
    }

    setSubiendo(true);
    setFeedback(null);
    try {
      await api.subirComprobantePagoDeclaracion(selectedDecl.id, archivoPago, {
        numeroOperacion,
        montoPagado,
        banco: bancoPago
      });
      await recargarDeclaraciones();
      setFeedback({
        tipo: "ok",
        msg: "Comprobante de pago enviado correctamente. Su contador procederá a registrarlo y validar la cancelación del tributo."
      });
      setSelectedDecl(null);
    } catch (err: any) {
      setFeedback({ tipo: "err", msg: err.message || "No se pudo subir el comprobante de pago." });
    } finally {
      setSubiendo(false);
    }
  };

  const getBadgeEstadoPago = (estado: DeclaracionMensual["estado_declaracion"]) => {
    switch (estado) {
      case "PAGADO":
        return (
          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-xs gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Pago Registrado por Contador
          </Badge>
        );
      case "COMPROBANTE_ENVIADO":
        return (
          <Badge className="bg-blue-100 text-blue-800 border-blue-300 text-xs gap-1">
            <Clock className="h-3.5 w-3.5" />
            Comprobante Enviado (En validación)
          </Badge>
        );
      case "CON_NPS":
      case "DECLARADO":
        return (
          <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-xs gap-1">
            <AlertTriangle className="h-3.5 w-3.5" />
            Pendiente de Pago (NPS Generado)
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-xs">
            Liquidación Calculada
          </Badge>
        );
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20 text-xs text-slate-500">
        Cargando liquidaciones tributarias y NPS...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs uppercase font-bold tracking-wider text-blue-600 dark:text-blue-400">
            Proceso de Tributación — Portal del Cliente
          </span>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-blue-600" />
            Pago de Tributos Mensuales (NPS) y Envío de Comprobante
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Revise su liquidación notificada por email/WhatsApp, pague el código NPS en su banco o Pago.pe y adjunte aquí el comprobante de pago.
          </p>
        </div>
        <a
          href="https://www.pagalo.pe/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Ir a Págalo.pe (SUNAT NPS)
        </a>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs font-medium flex items-center gap-2.5 ${
            feedback.tipo === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
              : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300"
          }`}
        >
          {feedback.tipo === "ok" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {declaraciones.length === 0 ? (
        <Card className="p-10 text-center space-y-2 border-slate-200 dark:border-slate-800">
          <Banknote className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600" />
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
            Aún no tiene liquidaciones tributarias notificadas
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Cuando su contador presente la Declaración Jurada mensual y genere el Código NPS, aparecerá aquí el importe exacto y la fecha límite para realizar su pago.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {declaraciones.map((decl) => {
            const requierePago = decl.estado_declaracion === "CON_NPS" || decl.estado_declaracion === "DECLARADO";
            const tieneVoucher = Boolean(decl.comprobante_pago_url || decl.comprobante_pago_nombre);

            return (
              <Card key={decl.id} className="border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
                <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/50">
                  <div>
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      <FileText className="h-4 w-4 text-blue-600" />
                      Liquidación Tributaria — Periodo {decl.periodo}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      N° Orden DJ: <strong className="font-mono">{decl.numero_orden_dj || "Pendiente"}</strong> • Régimen: {decl.regimen_tributario}
                    </CardDescription>
                  </div>
                  {getBadgeEstadoPago(decl.estado_declaracion)}
                </CardHeader>

                <CardContent className="p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <span className="text-slate-500 block">IGV Determinado</span>
                      <span className="font-mono font-bold text-base text-slate-900 dark:text-slate-100">
                        S/ {Number(decl.igv_determinado || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <span className="text-slate-500 block">Pago a Cuenta Renta</span>
                      <span className="font-mono font-bold text-base text-slate-900 dark:text-slate-100">
                        S/ {Number(decl.renta_determinada || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                      <span className="text-blue-700 dark:text-blue-300 font-semibold block">Total Tributo a Pagar</span>
                      <span className="font-mono font-black text-lg text-blue-700 dark:text-blue-300">
                        S/ {Number(decl.total_tributo_pagar || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800">
                      <span className="text-amber-700 dark:text-amber-300 font-semibold block">Código NPS SUNAT</span>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className="font-mono font-black text-base text-slate-900 dark:text-slate-100">
                          {decl.nps || "PENDIENTE"}
                        </span>
                        {decl.nps && (
                          <button
                            type="button"
                            onClick={() => handleCopyNps(decl.id, decl.nps!)}
                            className="p-1 rounded hover:bg-amber-200/60 text-amber-800 cursor-pointer"
                            title="Copiar NPS"
                          >
                            {copiedId === decl.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 block mt-0.5">
                        Vence: {decl.fecha_limite_pago ? String(decl.fecha_limite_pago).split("T")[0] : "Según cronograma"}
                      </span>
                    </div>
                  </div>

                  {decl.pago_observacion && decl.estado_declaracion !== "PAGADO" && (
                    <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 text-rose-800 dark:text-rose-300 text-xs">
                      <strong>Observación del contador:</strong> {decl.pago_observacion}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-xs text-slate-500 space-y-0.5">
                      {tieneVoucher ? (
                        <>
                          <p className="font-medium text-slate-700 dark:text-slate-300">
                            Comprobante adjunto: <span className="font-mono">{decl.comprobante_pago_nombre}</span>
                            {decl.numero_operacion_pago ? ` • Operación: ${decl.numero_operacion_pago}` : ""}
                          </p>
                          <p className="text-[11px]">
                            {decl.estado_declaracion === "PAGADO"
                              ? `Validado y registrado el ${decl.pago_registrado_fecha ? new Date(decl.pago_registrado_fecha).toLocaleString("es-PE") : "correctamente"}.`
                              : "Enviado al contador para su verificación y registro final."}
                          </p>
                        </>
                      ) : (
                        <p>Paso siguiente: pague el código NPS en su banco o Págalo.pe y envíe aquí la constancia.</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {clienteInfo?.id && decl.nps && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => api.descargarConstanciaPresentacion(clienteInfo.id, decl.periodo)}
                          className="text-xs gap-1.5"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Descargar Constancia DJ
                        </Button>
                      )}

                      {tieneVoucher && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => api.descargarComprobantePagoDeclaracion(decl.id, decl.comprobante_pago_nombre)}
                          className="text-xs gap-1.5"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Ver Comprobante
                        </Button>
                      )}

                      {decl.estado_declaracion !== "PAGADO" && (requierePago || decl.estado_declaracion === "COMPROBANTE_ENVIADO") && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => abrirSubidaPago(decl)}
                          className="text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <UploadCloud className="h-3.5 w-3.5" />
                          {tieneVoucher ? "Reenviar Comprobante de Pago" : "Enviar Comprobante de Pago"}
                        </Button>
                      )}
                    </div>
                  </div>

                  {selectedDecl?.id === decl.id && (
                    <form
                      onSubmit={handleEnviarComprobantePago}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-emerald-200 dark:border-emerald-800 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                          Subir Constancia / Comprobante de Pago de Tributos ({decl.periodo})
                        </h4>
                        <button
                          type="button"
                          onClick={() => setSelectedDecl(null)}
                          className="text-xs text-slate-500 hover:text-slate-800"
                        >
                          Cancelar
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Canal / Banco</Label>
                          <Input
                            value={bancoPago}
                            onChange={(e) => setBancoPago(e.target.value)}
                            placeholder="Ej. BCP, BBVA, Págalo.pe"
                            className="h-8 text-xs bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">N° Operación / Constancia</Label>
                          <Input
                            value={numeroOperacion}
                            onChange={(e) => setNumeroOperacion(e.target.value)}
                            placeholder="Ej. 004819273"
                            className="h-8 text-xs font-mono bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Monto Pagado (S/)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={montoPagado}
                            onChange={(e) => setMontoPagado(e.target.value)}
                            className="h-8 text-xs font-mono bg-white dark:bg-slate-900"
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs">Archivo del Comprobante (PDF, JPG, PNG)</Label>
                        <Input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.webp"
                          onChange={(e) => setArchivoPago(e.target.files?.[0] || null)}
                          className="h-9 text-xs bg-white dark:bg-slate-900 cursor-pointer"
                          required
                        />
                      </div>

                      <div className="flex justify-end gap-2">
                        <Button
                          type="submit"
                          disabled={subiendo}
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
                        >
                          <UploadCloud className="h-3.5 w-3.5" />
                          {subiendo ? "Enviando..." : "Enviar Comprobante al Contador"}
                        </Button>
                      </div>
                    </form>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
