"use client";

import React from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Send,
  Download,
  UploadCloud,
  FileCheck2,
  Calculator,
  Building2,
  CreditCard,
  MessageSquare,
  ExternalLink,
  ArrowRight,
  ArrowLeft,
  Search,
  Copy,
  FileText,
  Sparkles,
  Terminal
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, Cliente, DeclaracionMensual, SirePropuesta } from "@/lib/api";

interface PasosFinalesTributacionProps {
  pasoActual: 1 | 2 | 3 | 4 | 5 | 6;
  setPasoActual: (paso: 1 | 2 | 3 | 4 | 5 | 6) => void;
  clienteSeleccionado: Cliente | undefined;
  selectedPeriodo: string;
  sireTipo: "RCE" | "RVIE";
  setSireTipo: (tipo: "RCE" | "RVIE") => void;
  sirePropuesta: SirePropuesta | null;
  estadoRce: string | null;
  estadoRvie: string | null;
  declaracion: DeclaracionMensual | null;
  liqLoading: boolean;
  declarandoLoading: boolean;
  apiActionLoading: string | null;
  apiDirectaResult: any | null;
  apiTicketConsulta: string;
  setApiTicketConsulta: (v: string) => void;
  apiTicketResult: any | null;
  reemplazoModo: "sistema" | "archivo";
  setReemplazoModo: (v: "sistema" | "archivo") => void;
  reemplazoArchivoNombre: string;
  setReemplazoArchivoNombre: (v: string) => void;
  sunatIgvInput: string;
  setSunatIgvInput: (v: string) => void;
  sunatRentaInput: string;
  setSunatRentaInput: (v: string) => void;
  coeficienteInput: string;
  setCoeficienteInput: (v: string) => void;
  comparandoLoading: boolean;
  npsManualInput: string;
  setNpsManualInput: (v: string) => void;
  ordenDjInput: string;
  setOrdenDjInput: (v: string) => void;
  notificandoCliente: boolean;
  observacionPago: string;
  setObservacionPago: (v: string) => void;
  registrandoPago: boolean;
  copiadoTipo: string | null;
  copiarAlPortapapeles: (texto: string, tipo: string) => void;
  onAceptarPreliminar: () => void;
  onReemplazarPropuesta: () => void;
  onConsultarTicket: () => void;
  onConsolidarFinal: () => void;
  onRegistrarPreliminarSunat: () => void;
  onDescargarPlano: () => void;
  onRecalcularLiquidacion: () => void;
  onCompararConSunat: () => void;
  onDeclararYGenerarNps: () => void;
  onNotificarCliente: () => void;
  onRegistrarPagoCliente: (aprobado: boolean) => void;
  showNotification: (msg: string, isError?: boolean) => void;
}

export function PasosFinalesTributacion(props: PasosFinalesTributacionProps) {
  const {
    pasoActual,
    setPasoActual,
    clienteSeleccionado,
    selectedPeriodo,
    sireTipo,
    setSireTipo,
    sirePropuesta,
    estadoRce,
    estadoRvie,
    declaracion,
    liqLoading,
    declarandoLoading,
    apiActionLoading,
    apiDirectaResult,
    apiTicketConsulta,
    setApiTicketConsulta,
    apiTicketResult,
    reemplazoModo,
    setReemplazoModo,
    reemplazoArchivoNombre,
    setReemplazoArchivoNombre,
    sunatIgvInput,
    setSunatIgvInput,
    sunatRentaInput,
    setSunatRentaInput,
    coeficienteInput,
    setCoeficienteInput,
    comparandoLoading,
    npsManualInput,
    setNpsManualInput,
    ordenDjInput,
    setOrdenDjInput,
    notificandoCliente,
    observacionPago,
    setObservacionPago,
    registrandoPago,
    copiadoTipo,
    copiarAlPortapapeles,
    onAceptarPreliminar,
    onReemplazarPropuesta,
    onConsultarTicket,
    onConsolidarFinal,
    onRegistrarPreliminarSunat,
    onDescargarPlano,
    onRecalcularLiquidacion,
    onCompararConSunat,
    onDeclararYGenerarNps,
    onNotificarCliente,
    onRegistrarPagoCliente,
    showNotification
  } = props;

  if (pasoActual === 2) {
    return (
      <div className="space-y-5 animate-fade-in">
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <Badge className="mb-1.5 bg-blue-100 text-blue-800 border-blue-200 text-[10px]">
                Paso 2 TO-BE • Propuesta Preliminar y Control de Modificaciones
              </Badge>
              <CardTitle className="text-base font-bold">
                Generar y Enviar Propuesta Preliminar (¿Hay alguna modificación?)
              </CardTitle>
              <CardDescription className="text-xs">
                Genere el preliminar en SUNAT SIRE para el libro seleccionado o modifique/reemplace si aún faltan ajustes.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSireTipo("RCE")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${sireTipo === "RCE" ? "bg-blue-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600"
                  }`}
              >
                RCE ({estadoRce || "PENDIENTE"})
              </button>
              <button
                type="button"
                onClick={() => setSireTipo("RVIE")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${sireTipo === "RVIE" ? "bg-indigo-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600"
                  }`}
              >
                RVIE ({estadoRvie || "PENDIENTE"})
              </button>
            </div>
          </CardHeader>

          <CardContent className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Generar y Enviar Propuesta Preliminar */}
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-blue-600" />
                  A. Generar y Enviar Propuesta Preliminar ({sireTipo})
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Envía la aceptación de la propuesta {sireTipo} del periodo <strong>{selectedPeriodo}</strong> hacia el preliminar oficial de SUNAT y obtiene su Ticket.
                </p>
                <div className="flex gap-2 pt-1">
                  <Input
                    value={apiTicketConsulta}
                    onChange={(e) => setApiTicketConsulta(e.target.value)}
                    placeholder="Ticket SUNAT (ej. 202608...)"
                    className="h-8 text-xs font-mono bg-white dark:bg-slate-900"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onConsultarTicket}
                    disabled={apiActionLoading === "ticket" || !apiTicketConsulta.trim()}
                    className="h-8 text-xs shrink-0 gap-1"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Consultar Ticket
                  </Button>
                </div>
                {apiTicketResult && (
                  <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                    Ticket {apiTicketResult.numTicket}: {apiTicketResult.desEstado || apiTicketResult.codEstado || "Consultado"}
                  </p>
                )}
              </div>

              <Button
                type="button"
                onClick={onAceptarPreliminar}
                disabled={Boolean(apiActionLoading)}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold gap-2"
              >
                <Send className="h-3.5 w-3.5" />
                {apiActionLoading === "aceptar" ? "Enviando Preliminar..." : `Generar y Enviar Preliminar ${sireTipo}`}
              </Button>
            </div>

            {/* Bucle TO-BE: Modificar propuesta preliminar si hay alguna modificación */}
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  B. ¿Hay alguna modificación al Preliminar?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Si detecta cambios luego de generar el preliminar, ajuste comprobantes en el Paso 1 o envíe un reemplazo ZIP y vuelva a generar el preliminar.
                </p>

                <div className="flex items-center gap-4 text-xs pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" checked={reemplazoModo === "sistema"} onChange={() => setReemplazoModo("sistema")} />
                    <span>Estructura ContaTask</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" checked={reemplazoModo === "archivo"} onChange={() => setReemplazoModo("archivo")} />
                    <span>Archivo ZIP manual</span>
                  </label>
                </div>

                {reemplazoModo === "archivo" && (
                  <Input
                    value={reemplazoArchivoNombre}
                    onChange={(e) => setReemplazoArchivoNombre(e.target.value)}
                    placeholder={`LE${clienteSeleccionado?.ruc || "20..."}${selectedPeriodo.replace(/\D/g, "")}00080400021111.zip`}
                    className="h-8 text-xs font-mono bg-white dark:bg-slate-900"
                  />
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPasoActual(1)}
                  className="text-xs gap-1.5 flex-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Sí: Editar Comprobantes
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={onReemplazarPropuesta}
                  disabled={Boolean(apiActionLoading)}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5 flex-1"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  {apiActionLoading === "reemplazar" ? "Enviando..." : "Modificar / Reemplazar"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {apiDirectaResult && (
          <Card className="bg-slate-950 text-emerald-300 border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5" />
                Respuesta API SUNAT (Preliminar)
              </span>
            </div>
            <pre className="text-[11px] font-mono max-h-40 overflow-y-auto whitespace-pre-wrap break-all">
              {JSON.stringify(apiDirectaResult, null, 2)}
            </pre>
          </Card>
        )}

        <div className="flex items-center justify-between pt-2">
          <Button type="button" variant="outline" onClick={() => setPasoActual(1)} className="gap-2 text-xs">
            <ArrowLeft className="h-4 w-4" />
            Volver al Paso 1
          </Button>
          <Button
            type="button"
            onClick={() => setPasoActual(3)}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            No hay modificaciones → Enviar Propuesta Final (Paso 3)
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  if (pasoActual === 3) {
    return (
      <div className="space-y-5 animate-fade-in">
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <Badge className="w-fit mb-1.5 bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
              Paso 3 TO-BE • Enviar Propuesta Final a SUNAT (Libros Electrónicos)
            </Badge>
            <CardTitle className="text-base font-bold">
              Cierre de Libros Electrónicos (RCE y RVIE) — Periodo {selectedPeriodo}
            </CardTitle>
            <CardDescription className="text-xs">
              Consolide la propuesta final en ContaTask y registre el preliminar definitivo ante SUNAT para alimentar el cálculo de impuestos.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">RCE — Registro de Compras</p>
                  <p className="text-[11px] text-slate-500">Estado actual: {estadoRce || "NO_DESCARGADO"}</p>
                </div>
                <Badge variant={estadoRce === "FINAL_ACEPTADA" ? "success" : "outline"} className="font-mono text-xs">
                  {estadoRce || "PENDIENTE"}
                </Badge>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">RVIE — Registro de Ventas</p>
                  <p className="text-[11px] text-slate-500">Estado actual: {estadoRvie || "NO_DESCARGADO"}</p>
                </div>
                <Badge variant={estadoRvie === "FINAL_ACEPTADA" ? "success" : "outline"} className="font-mono text-xs">
                  {estadoRvie || "PENDIENTE"}
                </Badge>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                type="button"
                onClick={onConsolidarFinal}
                disabled={!sirePropuesta}
                className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <Check className="h-4 w-4" />
                Consolidar Propuesta Final ({sireTipo})
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={onRegistrarPreliminarSunat}
                disabled={Boolean(apiActionLoading)}
                className="gap-2 text-xs border-emerald-300 text-emerald-700 dark:text-emerald-300"
              >
                <FileCheck2 className="h-4 w-4" />
                {apiActionLoading === "registrar" ? "Enviando a SUNAT..." : `Enviar Registro Preliminar Definitivo SUNAT (${sireTipo})`}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={onDescargarPlano}
                disabled={!sirePropuesta}
                className="gap-2 text-xs"
              >
                <Download className="h-4 w-4" />
                Descargar TXT Libro Electrónico ({sireTipo})
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between pt-2">
          <Button type="button" variant="outline" onClick={() => setPasoActual(2)} className="gap-2 text-xs">
            <ArrowLeft className="h-4 w-4" />
            Volver al Paso 2
          </Button>
          <Button
            type="button"
            onClick={() => {
              onRecalcularLiquidacion();
              setPasoActual(4);
            }}
            className="gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            Ir al Paso 4: Calcular Impuestos y Comparar con SUNAT
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  if (pasoActual === 4) {
    const coincide = declaracion?.estado_coincidencia === "COINCIDE";

    return (
      <div className="space-y-5 animate-fade-in">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <Badge className="mb-1 bg-indigo-100 text-indigo-800 border-indigo-200 text-[10px]">
              Paso 4 TO-BE • Calcular Impuestos y Comparar con SUNAT
            </Badge>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Cálculo de Impuestos (Form. 621) vs Proyección SUNAT — {clienteSeleccionado?.razon_social}
            </h2>
            <p className="text-xs text-slate-500">
              Calcule IGV y Renta desde los Libros Electrónicos (RVIE y RCE), compare contra la proyección de SUNAT y verifique si coinciden.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={onRecalcularLiquidacion} disabled={liqLoading} className="gap-2 shrink-0">
            <RefreshCw className={`w-3.5 h-3.5 ${liqLoading ? "animate-spin" : ""}`} />
            Recalcular desde Libros
          </Button>
        </div>

        {declaracion && (
          <>
            <div
              className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${coincide
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 text-emerald-800 dark:text-emerald-300"
                : "bg-amber-50 dark:bg-amber-950/30 border-amber-300 text-amber-800 dark:text-amber-300"
                }`}
            >
              <div className="flex items-center gap-3">
                {coincide ? <CheckCircle2 className="w-6 h-6 shrink-0 text-emerald-600" /> : <AlertTriangle className="w-6 h-6 shrink-0 text-amber-600" />}
                <div>
                  <h3 className="font-bold text-sm">
                    {coincide
                      ? "¿Coinciden los cálculos? SÍ — Conformidad entre ContaTask y proyección SUNAT"
                      : "¿Coinciden los cálculos? NO — Discrepancia detectada; corrija o verifique registros y cálculo"}
                  </h3>
                  <p className="text-xs opacity-90">
                    {coincide
                      ? "Puede avanzar al envío de la Declaración Jurada y generación de NPS."
                      : "Ajuste el coeficiente de Renta, corrija la proyección SUNAT ingresada o regrese al Paso 1 para revisar comprobantes."}
                  </p>
                </div>
              </div>
              <Badge className="font-mono text-xs shrink-0">
                {coincide ? "COINCIDE 100%" : "DISCREPANCIA"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="border-blue-200 dark:border-blue-900">
                <CardHeader className="bg-blue-50/50 dark:bg-blue-950/30 border-b border-blue-100 dark:border-blue-900 pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-bold text-blue-900 dark:text-blue-300 flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-blue-600" />
                      Cálculo Interno (Libros Electrónicos ContaTask)
                    </CardTitle>
                    <Badge>{declaracion.regimen_tributario}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 space-y-2.5 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Ventas Netas Gravadas (RVIE):</span>
                    <span className="font-mono font-semibold">S/ {Number(declaracion.ventas_base).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Débito Fiscal (IGV Ventas):</span>
                    <span className="font-mono font-semibold text-emerald-600">+ S/ {Number(declaracion.ventas_igv).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Compras Netas Gravadas (RCE):</span>
                    <span className="font-mono font-semibold">S/ {Number(declaracion.compras_base).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Crédito Fiscal (IGV Compras):</span>
                    <span className="font-mono font-semibold text-rose-600">- S/ {Number(declaracion.compras_igv).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-2 bg-slate-50 dark:bg-slate-800/50 px-2 rounded-lg font-medium">
                    <span>IGV Determinado (Casilla 140):</span>
                    <span className="font-mono font-bold text-sm text-blue-600">S/ {Number(declaracion.igv_determinado).toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Coeficiente Renta:</span>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        step="0.005"
                        value={coeficienteInput}
                        onChange={(e) => setCoeficienteInput(e.target.value)}
                        className="w-24 h-7 text-xs font-mono text-right"
                      />
                      <span className="font-mono font-semibold">S/ {Number(declaracion.renta_determinada).toFixed(2)}</span>
                    </div>
                  </div>
                  <div className="flex justify-between py-2.5 bg-blue-50 dark:bg-blue-950/40 px-3 rounded-lg font-bold text-sm">
                    <span>Total Tributos a Pagar:</span>
                    <span className="font-mono text-base text-blue-700 dark:text-blue-300">S/ {Number(declaracion.total_tributo_pagar).toFixed(2)}</span>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-indigo-200 dark:border-indigo-900">
                <CardHeader className="bg-indigo-50/50 dark:bg-indigo-950/30 border-b border-indigo-100 dark:border-indigo-900 pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-bold text-indigo-900 dark:text-indigo-300 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-indigo-600" />
                      Proyección Extraída de SUNAT (Form. 621)
                    </CardTitle>
                    <Badge variant="outline">Verificar Coincidencia</Badge>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 space-y-3 text-xs">
                  <p className="text-slate-500">
                    Ingrese los montos proyectados por SUNAT (Form. 621 Casillas 140 y 312) para validar la coincidencia automática o detectar diferencias:
                  </p>
                  <div className="space-y-1">
                    <Label className="text-xs">Casilla 140 — IGV Proyectado SUNAT (S/)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={sunatIgvInput}
                      onChange={(e) => setSunatIgvInput(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Casilla 312 — Pago a Cuenta Renta SUNAT (S/)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={sunatRentaInput}
                      onChange={(e) => setSunatRentaInput(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="flex justify-between py-2.5 bg-indigo-50 dark:bg-indigo-950/40 px-3 rounded-lg font-bold text-sm">
                    <span>Total Proyectado SUNAT:</span>
                    <span className="font-mono text-base text-indigo-700 dark:text-indigo-300">
                      S/ {(Number(sunatIgvInput || 0) + Number(sunatRentaInput || 0)).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      onClick={onCompararConSunat}
                      disabled={comparandoLoading}
                      className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs gap-1.5"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {comparandoLoading ? "Comparando..." : "Comparar y Guardar Verificación"}
                    </Button>
                    {!coincide && (
                      <Button type="button" variant="outline" onClick={() => setPasoActual(1)} className="text-xs gap-1.5 border-amber-300 text-amber-700">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Corregir Registros SIRE
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}

        <div className="flex items-center justify-between pt-2">
          <Button type="button" variant="outline" onClick={() => setPasoActual(3)} className="gap-2 text-xs">
            <ArrowLeft className="h-4 w-4" />
            Volver al Paso 3
          </Button>
          <Button
            type="button"
            onClick={() => setPasoActual(5)}
            className="gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            Continuar al Paso 5: Declaración Jurada y NPS
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  if (pasoActual === 5) {
    return (
      <div className="space-y-5 animate-fade-in">
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <Badge className="w-fit mb-1.5 bg-blue-100 text-blue-800 border-blue-200 text-[10px]">
              Paso 5 TO-BE • Declaración Jurada, Constancia, NPS y Notificación al Cliente
            </Badge>
            <CardTitle className="text-base font-bold">
              Presentar DJ Form. 621, Descargar Constancia / NPS y Notificar al Cliente
            </CardTitle>
            <CardDescription className="text-xs">
              Complete la presentación en SUNAT, descargue la constancia con el NPS y envíe el aviso por Email y WhatsApp con monto y fecha límite.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 5.1 Enviar DJ y Generar NPS */}
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/30 dark:bg-blue-950/20 space-y-3 flex flex-col justify-between">
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">5.1 Enviar DJ en SUNAT y Generar NPS</h3>
                <div className="space-y-1">
                  <Label className="text-[11px]">N° Orden DJ SUNAT (opcional, se genera si queda vacío)</Label>
                  <Input
                    value={ordenDjInput}
                    onChange={(e) => setOrdenDjInput(e.target.value)}
                    placeholder={declaracion?.numero_orden_dj || "Ej. 98123456"}
                    className="h-8 text-xs font-mono bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Código NPS SUNAT (opcional, se genera si queda vacío)</Label>
                  <Input
                    value={npsManualInput}
                    onChange={(e) => setNpsManualInput(e.target.value)}
                    placeholder={declaracion?.nps || "Ej. 8012345678"}
                    className="h-8 text-xs font-mono bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
              <Button
                type="button"
                onClick={onDeclararYGenerarNps}
                disabled={declarandoLoading}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                {declarandoLoading ? "Presentando..." : declaracion?.nps ? "Actualizar DJ y NPS" : "Enviar DJ y Generar NPS"}
              </Button>
            </div>

            {/* 5.2 Descargar Constancia y Ver NPS */}
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/30 dark:bg-emerald-950/20 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">5.2 Constancia de Presentación y NPS</h3>
                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Número de Pago SUNAT (NPS)</span>
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-black text-lg text-emerald-600 dark:text-emerald-400">
                      {declaracion?.nps || "PENDIENTE"}
                    </span>
                    {declaracion?.nps && (
                      <button
                        type="button"
                        onClick={() => copiarAlPortapapeles(declaracion.nps!, "nps")}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                        title="Copiar NPS"
                      >
                        {copiadoTipo === "nps" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">Orden DJ: {declaracion?.numero_orden_dj || "Pendiente"}</p>
                  <p className="text-[11px] text-slate-500">
                    Fecha Límite: {declaracion?.fecha_limite_pago ? String(declaracion.fecha_limite_pago).split("T")[0] : "-"}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!clienteSeleccionado || !declaracion?.nps}
                onClick={() => {
                  if (clienteSeleccionado) {
                    api.descargarConstanciaPresentacion(clienteSeleccionado.id, selectedPeriodo)
                      .then(() => showNotification("Constancia de Presentación descargada."))
                      .catch((e) => showNotification(e.message, true));
                  }
                }}
                className="w-full text-xs gap-1.5 border-emerald-300 text-emerald-700 dark:text-emerald-300"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar Constancia de Presentación
              </Button>
            </div>

            {/* 5.3 Notificar al Cliente (Email / WhatsApp) */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">5.3 Notificar al Cliente</h3>
                  <Badge variant={declaracion?.notificado_cliente ? "success" : "outline"} className="text-[10px]">
                    {declaracion?.notificado_cliente ? "Notificado" : "Pendiente"}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Envía importe <strong>S/ {Number(declaracion?.total_tributo_pagar || 0).toFixed(2)}</strong>, código NPS y fecha límite por Email y WhatsApp:
                </p>
                <div className="text-[11px] text-slate-500 space-y-0.5 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  <p><strong>Email:</strong> {clienteSeleccionado?.email || "Sin correo registrado"}</p>
                  <p><strong>WhatsApp:</strong> {clienteSeleccionado?.celular || "Sin celular registrado"}</p>
                </div>
              </div>
              <Button
                type="button"
                onClick={onNotificarCliente}
                disabled={notificandoCliente || !declaracion}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                {notificandoCliente ? "Enviando aviso..." : "Notificar por Email y WhatsApp"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between pt-2">
          <Button type="button" variant="outline" onClick={() => setPasoActual(4)} className="gap-2 text-xs">
            <ArrowLeft className="h-4 w-4" />
            Volver al Paso 4
          </Button>
          <Button
            type="button"
            onClick={() => setPasoActual(6)}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            Ir al Paso 6: Pago del Cliente y Registro Contable
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  // Paso 6: Pago del Cliente y Registro Contable del Comprobante Subido
  const tieneVoucher = Boolean(declaracion?.comprobante_pago_url || declaracion?.comprobante_pago_nombre);
  const estaPagado = declaracion?.estado_declaracion === "PAGADO";

  return (
    <div className="space-y-5 animate-fade-in">
      <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <Badge className="mb-1.5 bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
              Paso 6 TO-BE • Pago de Tributos del Cliente & Registro Contable
            </Badge>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-emerald-600" />
              Registrar Comprobante de Pago Subido por el Cliente
            </CardTitle>
            <CardDescription className="text-xs">
              El cliente realiza el pago del NPS desde su Portal y sube su constancia; el contador verifica y registra el pago final.
            </CardDescription>
          </div>
          {clienteSeleccionado?.ruc && (
            <Link
              href={`/portal-cliente/tributos?ruc=${encodeURIComponent(clienteSeleccionado.ruc)}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Abrir Vista Pago Cliente
            </Link>
          )}
        </CardHeader>

        <CardContent className="p-5 space-y-4">
          {!declaracion ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Primero calcule la liquidación y genere el NPS en los pasos 4 y 5.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
                  <span className="text-slate-500 block">Estado Declaración / Pago</span>
                  <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5 block">
                    {declaracion.estado_declaracion}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
                  <span className="text-slate-500 block">Importe & Código NPS</span>
                  <span className="font-mono font-bold text-sm text-blue-700 dark:text-blue-300 mt-0.5 block">
                    S/ {Number(declaracion.total_tributo_pagar || 0).toFixed(2)} • NPS {declaracion.nps || "N/A"}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
                  <span className="text-slate-500 block">Comprobante Subido por Cliente</span>
                  <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5 block truncate">
                    {declaracion.comprobante_pago_nombre || "Aún no enviado"}
                  </span>
                </div>
              </div>

              {tieneVoucher ? (
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-emerald-900 dark:text-emerald-200">
                        Voucher recibido: {declaracion.comprobante_pago_nombre}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        Banco/Canal: <strong>{declaracion.banco_pago || "-"}</strong> • N° Operación:{" "}
                        <strong className="font-mono">{declaracion.numero_operacion_pago || "-"}</strong> • Monto pagado:{" "}
                        <strong className="font-mono">S/ {Number(declaracion.monto_pagado ?? declaracion.total_tributo_pagar).toFixed(2)}</strong>
                      </p>
                      {declaracion.comprobante_pago_fecha && (
                        <p className="text-[11px] text-slate-500">
                          Enviado por el cliente el {new Date(declaracion.comprobante_pago_fecha).toLocaleString("es-PE")}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => api.descargarComprobantePagoDeclaracion(declaracion.id, declaracion.comprobante_pago_nombre)}
                      className="text-xs gap-1.5 bg-white dark:bg-slate-900 shrink-0"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Ver / Descargar Voucher
                    </Button>
                  </div>

                  {!estaPagado ? (
                    <div className="space-y-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-800/60">
                      <Label className="text-xs">Observación / Nota contable de registro</Label>
                      <Input
                        value={observacionPago}
                        onChange={(e) => setObservacionPago(e.target.value)}
                        placeholder="Ej. Pago verificado en extracto bancario y registrado en libro caja."
                        className="h-8 text-xs bg-white dark:bg-slate-900"
                      />
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          type="button"
                          onClick={() => onRegistrarPagoCliente(true)}
                          disabled={registrandoPago}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {registrandoPago ? "Registrando..." : "Registrar Comprobante y Marcar PAGADO"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => onRegistrarPagoCliente(false)}
                          disabled={registrandoPago}
                          className="text-xs text-rose-600 border-rose-300 hover:bg-rose-50"
                        >
                          Observar Comprobante (Solicitar Reenvío)
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                      Proceso de Tributación 1 completado — Comprobante registrado el{" "}
                      {declaracion.pago_registrado_fecha
                        ? new Date(declaracion.pago_registrado_fecha).toLocaleString("es-PE")
                        : "correctamente"}
                      .
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2 text-xs text-slate-500">
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    En espera de que el cliente realice el pago del NPS y suba el comprobante en su Portal Cliente.
                  </p>
                  <Button type="button" variant="outline" size="sm" onClick={onRecalcularLiquidacion} className="gap-1.5 text-xs">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Actualizar Estado del Pago
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between pt-2">
        <Button type="button" variant="outline" onClick={() => setPasoActual(5)} className="gap-2 text-xs">
          <ArrowLeft className="h-4 w-4" />
          Volver al Paso 5
        </Button>
      </div>
    </div>
  );
}

