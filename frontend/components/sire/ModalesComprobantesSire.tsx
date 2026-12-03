"use client";

import React, { useMemo, useState } from "react";
import {
  Plus,
  UploadCloud,
  FileSpreadsheet,
  Globe,
  CheckCircle2,
  AlertTriangle,
  Download,
  ChevronDown,
  ChevronUp,
  Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Cliente, SireComprobante } from "@/lib/api";

export const TIPOS_COMPROBANTE_SIRE = [
  { codigo: "01", nombre: "01 - Factura" },
  { codigo: "03", nombre: "03 - Boleta de Venta" },
  { codigo: "04", nombre: "04 - Liquidación de Compra" },
  { codigo: "05", nombre: "05 - Boleto Transporte Aéreo" },
  { codigo: "06", nombre: "06 - Carta Porte Aéreo" },
  { codigo: "07", nombre: "07 - Nota de Crédito" },
  { codigo: "08", nombre: "08 - Nota de Débito" },
  { codigo: "11", nombre: "11 - Póliza Bolsa de Valores" },
  { codigo: "12", nombre: "12 - Ticket Máquina Registradora" },
  { codigo: "13", nombre: "13 - Doc. Bancos y Seguros" },
  { codigo: "14", nombre: "14 - Recibo Serv. Públicos (Luz/Agua/Tel)" },
  { codigo: "15", nombre: "15 - Boleto Transporte Urbano" },
  { codigo: "16", nombre: "16 - Boleto Viaje Interprovincial" },
  { codigo: "18", nombre: "18 - Documentos emitidos por AFP" },
  { codigo: "21", nombre: "21 - Conocimiento Embarque Marítimo" },
  { codigo: "24", nombre: "24 - Cert. Pago Regalías PERUPETRO" },
  { codigo: "25", nombre: "25 - Documento de Atribución IGV" },
  { codigo: "27", nombre: "27 - Seguro Complementario SCTR" },
  { codigo: "28", nombre: "28 - Tarifa CORPAC" },
  { codigo: "30", nombre: "30 - Doc. Empresas Adq. Tarjetas" },
  { codigo: "32", nombre: "32 - Doc. Concesionarias Gas Natural" },
  { codigo: "34", nombre: "34 - Documento del Operador" },
  { codigo: "35", nombre: "35 - Documento del Partícipe" },
  { codigo: "36", nombre: "36 - Recibo Distribución Gas Natural" },
  { codigo: "37", nombre: "37 - Doc. Revisiones Técnicas" },
  { codigo: "42", nombre: "42 - Doc. Empresas Adq. Productos" },
  { codigo: "43", nombre: "43 - Boleto Aviación no Regular" },
  { codigo: "44", nombre: "44 - Boleto Servicio Ferroviario" },
  { codigo: "45", nombre: "45 - Doc. Centros Educativos/Culturales" },
  { codigo: "48", nombre: "48 - Comprobante Ley 29972" },
  { codigo: "49", nombre: "49 - Constancia Depósito IVAP" },
  { codigo: "50", nombre: "50 - DAM (Importación Aduanas)" },
  { codigo: "52", nombre: "52 - DSI (Despacho Simplificado)" },
  { codigo: "55", nombre: "55 - Boleto Ferroviario BVME" },
  { codigo: "56", nombre: "56 - Comprobante de Pago SEAE" },
  { codigo: "87", nombre: "87 - Nota de Crédito Especial" },
  { codigo: "88", nombre: "88 - Nota de Débito Especial" },
  { codigo: "00", nombre: "00 - Otros comprobantes autorizados" }
];

export const TIPOS_DOC_IDENTIDAD = [
  { codigo: "6", nombre: "6 - RUC" },
  { codigo: "1", nombre: "1 - DNI" },
  { codigo: "4", nombre: "4 - Carnet de Extranjería" },
  { codigo: "7", nombre: "7 - Pasaporte" },
  { codigo: "0", nombre: "0 - Doc. Trib. No Domiciliado / Otros" },
  { codigo: "A", nombre: "A - Cédula Diplomática" }
];

export function etiquetaTipoComprobante(codigo?: string): string {
  const clean = String(codigo || "01").padStart(2, "0");
  const found = TIPOS_COMPROBANTE_SIRE.find((t) => t.codigo === clean);
  return found ? found.nombre.replace(`${clean} - `, `${clean} `) : clean;
}

interface ModalAgregarProps {
  open: boolean;
  onClose: () => void;
  cliente?: Cliente;
  periodo: string;
  tipoRegistro: "RCE" | "RVIE";
  submitting: boolean;
  onSubmit: (payload: Record<string, any>) => Promise<void>;
}

export function ModalAgregarComprobanteSire({
  open,
  onClose,
  cliente,
  periodo,
  tipoRegistro,
  submitting,
  onSubmit
}: ModalAgregarProps) {
  const [tab, setTab] = useState<"comprobante" | "campos_libres">("comprobante");
  const [mostrarModificado, setMostrarModificado] = useState(false);

  const [codCar, setCodCar] = useState("");
  const [fechaEmision, setFechaEmision] = useState(new Date().toISOString().slice(0, 10));
  const [fechaVcto, setFechaVcto] = useState("");
  const [tipoComprobante, setTipoComprobante] = useState("01");
  const [serie, setSerie] = useState("");
  const [anioEmision, setAnioEmision] = useState("");
  const [numero, setNumero] = useState("");
  const [nroFinalRango, setNroFinalRango] = useState("");

  const [tipoDocIdentidad, setTipoDocIdentidad] = useState("6");
  const [emisorRuc, setEmisorRuc] = useState("");
  const [emisorRazonSocial, setEmisorRazonSocial] = useState("");

  const [baseGrav, setBaseGrav] = useState("100.00");
  const [igvGrav, setIgvGrav] = useState("18.00");
  const [baseGravNoGrav, setBaseGravNoGrav] = useState("0.00");
  const [igvGravNoGrav, setIgvGravNoGrav] = useState("0.00");
  const [baseNoGrav, setBaseNoGrav] = useState("0.00");
  const [igvNoGrav, setIgvNoGrav] = useState("0.00");
  const [valorAdqNoGrav, setValorAdqNoGrav] = useState("0.00");
  const [isc, setIsc] = useState("0.00");
  const [icbper, setIcbper] = useState("0.00");
  const [otrosTributos, setOtrosTributos] = useState("0.00");
  const [montoTotal, setMontoTotal] = useState("118.00");
  const [moneda, setMoneda] = useState("PEN");
  const [tipoCambio, setTipoCambio] = useState("1.000");

  const [clasifBssSss, setClasifBssSss] = useState("");
  const [detraccion, setDetraccion] = useState("");
  const [tipoNota, setTipoNota] = useState("");
  const [estComp, setEstComp] = useState("1");
  const [fechaEmisionMod, setFechaEmisionMod] = useState("");
  const [tipoCpMod, setTipoCpMod] = useState("");
  const [serieCpMod, setSerieCpMod] = useState("");
  const [codDamDsi, setCodDamDsi] = useState("");
  const [nroCpMod, setNroCpMod] = useState("");
  const [idProyecto, setIdProyecto] = useState("");
  const [porcParticipacion, setPorcParticipacion] = useState("");
  const [imb, setImb] = useState("");

  const [campoLibre1, setCampoLibre1] = useState("");
  const [campoLibre2, setCampoLibre2] = useState("");
  const [campoLibre3, setCampoLibre3] = useState("");

  const tieneCredenciales = Boolean(cliente?.sunat_client_id && cliente?.usuario_sol);
  const [registrarEnSunat, setRegistrarEnSunat] = useState(true);
  const [faseEnvio, setFaseEnvio] = useState<"propuesta" | "preliminar">("propuesta");

  if (!open) return null;

  const toN = (v: string) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const recalcularTotal = (nextValues: Partial<Record<string, string>> = {}) => {
    const b1 = toN(nextValues.baseGrav ?? baseGrav);
    const i1 = toN(nextValues.igvGrav ?? igvGrav);
    const b2 = toN(nextValues.baseGravNoGrav ?? baseGravNoGrav);
    const i2 = toN(nextValues.igvGravNoGrav ?? igvGravNoGrav);
    const b3 = toN(nextValues.baseNoGrav ?? baseNoGrav);
    const i3 = toN(nextValues.igvNoGrav ?? igvNoGrav);
    const ng = toN(nextValues.valorAdqNoGrav ?? valorAdqNoGrav);
    const sc = toN(nextValues.isc ?? isc);
    const ic = toN(nextValues.icbper ?? icbper);
    const ot = toN(nextValues.otrosTributos ?? otrosTributos);
    const sum = b1 + i1 + b2 + i2 + b3 + i3 + ng + sc + ic + ot;
    setMontoTotal((Math.round(sum * 100) / 100).toFixed(2));
  };

  const handleBaseGravChange = (val: string) => {
    setBaseGrav(val);
    const baseNum = toN(val);
    const igvCalc = (Math.round(baseNum * 0.18 * 100) / 100).toFixed(2);
    setIgvGrav(igvCalc);
    recalcularTotal({ baseGrav: val, igvGrav: igvCalc });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const camposLibres = [campoLibre1, campoLibre2, campoLibre3].map((s) => s.trim()).filter(Boolean);
    await onSubmit({
      tipo_registro: tipoRegistro,
      tipo_comprobante: tipoComprobante,
      serie: serie.trim().toUpperCase(),
      numero: numero.trim(),
      cod_car: codCar.trim() || null,
      fecha_emision: fechaEmision,
      fecha_vcto: fechaVcto || null,
      tipo_doc_identidad: tipoDocIdentidad,
      emisor_ruc: emisorRuc.trim(),
      emisor_razon_social: emisorRazonSocial.trim(),
      moneda,
      tipo_cambio: moneda === "PEN" ? 1 : toN(tipoCambio) || 1,
      base_imponible: toN(baseGrav),
      igv: toN(igvGrav),
      monto_total: toN(montoTotal),
      registrarEnSunat: registrarEnSunat && tieneCredenciales,
      fase: faseEnvio,
      datos_adicionales: {
        anio_emision: anioEmision.trim(),
        nro_final_rango: nroFinalRango.trim(),
        base_imponible_grav_no_grav: toN(baseGravNoGrav),
        igv_grav_no_grav: toN(igvGravNoGrav),
        base_imponible_no_grav: toN(baseNoGrav),
        igv_no_grav: toN(igvNoGrav),
        valor_adq_no_grav: toN(valorAdqNoGrav),
        isc: toN(isc),
        icbper: toN(icbper),
        otros_tributos: toN(otrosTributos),
        clasif_bss_sss: clasifBssSss,
        detraccion: detraccion.trim(),
        tipo_nota: tipoNota.trim(),
        est_comp: estComp.trim(),
        fecha_emision_mod: fechaEmisionMod,
        tipo_cp_mod: tipoCpMod,
        serie_cp_mod: serieCpMod.trim().toUpperCase(),
        cod_dam_dsi: codDamDsi,
        nro_cp_mod: nroCpMod.trim(),
        id_proyecto: idProyecto.trim(),
        porc_participacion: porcParticipacion.trim(),
        imb: imb.trim(),
        campos_libres: camposLibres
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2">
            <Plus className="w-5 h-5" />
            <h3 className="font-bold text-sm sm:text-base">
              Agregar Comprobante de Pago — SIRE ({tipoRegistro})
            </h3>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer text-lg leading-none px-1">
            ✕
          </button>
        </div>

        {/* Pestañas estilo SIRE */}
        <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 text-xs font-bold shrink-0">
          <button
            type="button"
            onClick={() => setTab("comprobante")}
            className={`py-2.5 text-center transition-colors ${tab === "comprobante"
              ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-b-2 border-blue-600"
              : "text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              }`}
          >
            Comprobante de Pago
          </button>
          <button
            type="button"
            onClick={() => setTab("campos_libres")}
            className={`py-2.5 text-center transition-colors ${tab === "campos_libres"
              ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-b-2 border-blue-600"
              : "text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              }`}
          >
            Campos Libres y Datos Adicionales
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {tab === "comprobante" ? (
            <>
              {/* SECCIÓN 1: DATOS GENERALES */}
              <div className="space-y-3">
                <div className="inline-block px-3 py-1 rounded bg-blue-700 text-white font-bold text-[11px]">
                  Datos Generales
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <Label className="text-[11px] text-slate-500">RUC Contribuyente</Label>
                    <Input value={cliente?.ruc || ""} disabled className="h-8 text-xs font-mono bg-slate-100 dark:bg-slate-800" />
                  </div>
                  <div className="sm:col-span-2">
                    <Label className="text-[11px] text-slate-500">Razón Social</Label>
                    <Input value={cliente?.razon_social || ""} disabled className="h-8 text-xs bg-slate-100 dark:bg-slate-800" />
                  </div>
                  <div>
                    <Label className="text-[11px] text-slate-500">Período / CAR SUNAT</Label>
                    <div className="flex gap-1.5">
                      <Input value={periodo.replace("-", "")} disabled className="h-8 w-20 text-xs font-mono bg-slate-100 dark:bg-slate-800" />
                      <Input
                        value={codCar}
                        onChange={(e) => setCodCar(e.target.value)}
                        placeholder="CAR (opcional)"
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div>
                    <Label className="text-[11px]">Fecha de Emisión *</Label>
                    <Input
                      type="date"
                      required
                      value={fechaEmision}
                      onChange={(e) => setFechaEmision(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Fecha Vcto/Pago</Label>
                    <Input
                      type="date"
                      value={fechaVcto}
                      onChange={(e) => setFechaVcto(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <Label className="text-[11px]">Tipo de CP *</Label>
                    <select
                      value={tipoComprobante}
                      onChange={(e) => setTipoComprobante(e.target.value)}
                      className="w-full h-8 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2"
                    >
                      {TIPOS_COMPROBANTE_SIRE.map((t) => (
                        <option key={t.codigo} value={t.codigo}>
                          {t.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">Serie CP *</Label>
                    <Input
                      required
                      value={serie}
                      onChange={(e) => setSerie(e.target.value)}
                      placeholder="Ej. F001 o 0001"
                      className="h-8 text-xs font-mono uppercase"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Nro CP / Inicial *</Label>
                    <Input
                      required
                      value={numero}
                      onChange={(e) => setNumero(e.target.value)}
                      placeholder="Ej. 00000123"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <Label className="text-[11px] text-slate-500">Año (DAM/DSI 50,52)</Label>
                    <Input
                      value={anioEmision}
                      onChange={(e) => setAnioEmision(e.target.value)}
                      placeholder="Ej. 2026"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-slate-500">Nro Final (Rango)</Label>
                    <Input
                      value={nroFinalRango}
                      onChange={(e) => setNroFinalRango(e.target.value)}
                      placeholder="Opcional"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* SECCIÓN 2: DATOS DEL PROVEEDOR / CONTRAPARTE */}
              <div className="space-y-3 pt-1">
                <div className="inline-block px-3 py-1 rounded bg-blue-700 text-white font-bold text-[11px]">
                  Datos del {tipoRegistro === "RCE" ? "Proveedor" : "Cliente"}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <Label className="text-[11px]">Tipo Doc Identidad *</Label>
                    <select
                      value={tipoDocIdentidad}
                      onChange={(e) => setTipoDocIdentidad(e.target.value)}
                      className="w-full h-8 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2"
                    >
                      {TIPOS_DOC_IDENTIDAD.map((d) => (
                        <option key={d.codigo} value={d.codigo}>
                          {d.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">Nro Doc Identidad *</Label>
                    <Input
                      required
                      value={emisorRuc}
                      onChange={(e) => setEmisorRuc(e.target.value)}
                      placeholder="Ej. 20100053455"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label className="text-[11px]">Apellidos Nombres / Razón Social *</Label>
                    <Input
                      required
                      value={emisorRazonSocial}
                      onChange={(e) => setEmisorRazonSocial(e.target.value)}
                      placeholder="Razón social del proveedor o emisor"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* SECCIÓN 3: DETALLE DEL CP */}
              <div className="space-y-3 pt-1">
                <div className="inline-block px-3 py-1 rounded bg-blue-700 text-white font-bold text-[11px]">
                  Detalle del CP
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <Label className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">Base Imp Dest Grav *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      required
                      value={baseGrav}
                      onChange={(e) => handleBaseGravChange(e.target.value)}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">IGV / IPM Dest Grav *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      required
                      value={igvGrav}
                      onChange={(e) => {
                        setIgvGrav(e.target.value);
                        recalcularTotal({ igvGrav: e.target.value });
                      }}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] font-bold">Total CP *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      required
                      value={montoTotal}
                      onChange={(e) => setMontoTotal(e.target.value)}
                      className="h-8 text-xs font-mono font-bold text-right bg-emerald-50/50 dark:bg-emerald-950/20"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px]">Moneda *</Label>
                      <select
                        value={moneda}
                        onChange={(e) => setMoneda(e.target.value)}
                        className="w-full h-8 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2"
                      >
                        <option value="PEN">PEN - Sol</option>
                        <option value="USD">USD - Dólar</option>
                        <option value="EUR">EUR - Euro</option>
                      </select>
                    </div>
                    <div>
                      <Label className="text-[11px]">T. Cambio</Label>
                      <Input
                        type="number"
                        step="0.001"
                        disabled={moneda === "PEN"}
                        value={tipoCambio}
                        onChange={(e) => setTipoCambio(e.target.value)}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div>
                    <Label className="text-[10px] text-slate-500">Base Imp Dest Grav No Grav</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={baseGravNoGrav}
                      onChange={(e) => {
                        setBaseGravNoGrav(e.target.value);
                        recalcularTotal({ baseGravNoGrav: e.target.value });
                      }}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-slate-500">IGV Dest Grav No Grav</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={igvGravNoGrav}
                      onChange={(e) => {
                        setIgvGravNoGrav(e.target.value);
                        recalcularTotal({ igvGravNoGrav: e.target.value });
                      }}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-slate-500">Base Imp Dest No Grav</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={baseNoGrav}
                      onChange={(e) => {
                        setBaseNoGrav(e.target.value);
                        recalcularTotal({ baseNoGrav: e.target.value });
                      }}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-slate-500">IGV Dest No Grav</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={igvNoGrav}
                      onChange={(e) => {
                        setIgvNoGrav(e.target.value);
                        recalcularTotal({ igvNoGrav: e.target.value });
                      }}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-slate-500">Valor Adq No Grav (Exon/Inaf)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={valorAdqNoGrav}
                      onChange={(e) => {
                        setValorAdqNoGrav(e.target.value);
                        recalcularTotal({ valorAdqNoGrav: e.target.value });
                      }}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-slate-500">ISC</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={isc}
                      onChange={(e) => {
                        setIsc(e.target.value);
                        recalcularTotal({ isc: e.target.value });
                      }}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-slate-500">ICBPER</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={icbper}
                      onChange={(e) => {
                        setIcbper(e.target.value);
                        recalcularTotal({ icbper: e.target.value });
                      }}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-slate-500">Otros Trib / Cargos</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={otrosTributos}
                      onChange={(e) => {
                        setOtrosTributos(e.target.value);
                        recalcularTotal({ otrosTributos: e.target.value });
                      }}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                </div>

                {/* Documento Modificado (NC / ND) */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setMostrarModificado((v) => !v)}
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    {mostrarModificado ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    Documento Modificado / Detracción / Clasificación (Notas 07, 08, 87, 88 y Bss/Sss)
                  </button>

                  {mostrarModificado && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                      <div>
                        <Label className="text-[10px]">Fecha Emisión Doc Mod</Label>
                        <Input type="date" value={fechaEmisionMod} onChange={(e) => setFechaEmisionMod(e.target.value)} className="h-8 text-xs" />
                      </div>
                      <div>
                        <Label className="text-[10px]">Tipo CP Modificado</Label>
                        <select
                          value={tipoCpMod}
                          onChange={(e) => setTipoCpMod(e.target.value)}
                          className="w-full h-8 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2"
                        >
                          <option value="">(Ninguno)</option>
                          {TIPOS_COMPROBANTE_SIRE.map((t) => (
                            <option key={t.codigo} value={t.codigo}>
                              {t.nombre}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <Label className="text-[10px]">Serie CP Modificado</Label>
                        <Input value={serieCpMod} onChange={(e) => setSerieCpMod(e.target.value)} placeholder="Ej. F001" className="h-8 text-xs font-mono" />
                      </div>
                      <div>
                        <Label className="text-[10px]">Nro CP Modificado</Label>
                        <Input value={nroCpMod} onChange={(e) => setNroCpMod(e.target.value)} placeholder="Ej. 000123" className="h-8 text-xs font-mono" />
                      </div>
                      <div>
                        <Label className="text-[10px]">Clasif de Bss y Sss</Label>
                        <select
                          value={clasifBssSss}
                          onChange={(e) => setClasifBssSss(e.target.value)}
                          className="w-full h-8 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2"
                        >
                          <option value="">Seleccionar</option>
                          <option value="1">1 - Mercadería / Materia Prima</option>
                          <option value="2">2 - Activo Fijo</option>
                          <option value="3">3 - Otros Activos</option>
                          <option value="4">4 - Gastos Educación/Recrea/Otros</option>
                          <option value="5">5 - Otros gastos no anteriores</option>
                        </select>
                      </div>
                      <div>
                        <Label className="text-[10px]">Marca Detracción</Label>
                        <Input value={detraccion} onChange={(e) => setDetraccion(e.target.value)} placeholder="Ej. D o vacío" className="h-8 text-xs" />
                      </div>
                      <div>
                        <Label className="text-[10px]">Cod DAM o DSI</Label>
                        <Input value={codDamDsi} onChange={(e) => setCodDamDsi(e.target.value)} placeholder="Aduanas (opcional)" className="h-8 text-xs font-mono" />
                      </div>
                      <div>
                        <Label className="text-[10px]">Tipo Nota (NC/ND)</Label>
                        <Input value={tipoNota} onChange={(e) => setTipoNota(e.target.value)} placeholder="Ej. 01" className="h-8 text-xs font-mono" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Campos Libres del Contribuyente (CLU)</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-[11px]">Campo Libre 1</Label>
                    <Input value={campoLibre1} onChange={(e) => setCampoLibre1(e.target.value)} placeholder="Centro de costos / glosa" className="h-8 text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">Campo Libre 2</Label>
                    <Input value={campoLibre2} onChange={(e) => setCampoLibre2(e.target.value)} placeholder="Opcional" className="h-8 text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">Campo Libre 3</Label>
                    <Input value={campoLibre3} onChange={(e) => setCampoLibre3(e.target.value)} placeholder="Opcional" className="h-8 text-xs" />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <Label className="text-[11px]">ID Proyecto Operadores</Label>
                  <Input value={idProyecto} onChange={(e) => setIdProyecto(e.target.value)} className="h-8 text-xs" />
                </div>
                <div>
                  <Label className="text-[11px]">% Participación</Label>
                  <Input value={porcParticipacion} onChange={(e) => setPorcParticipacion(e.target.value)} placeholder="00.0" className="h-8 text-xs" />
                </div>
                <div>
                  <Label className="text-[11px]">IMB Ley 31053</Label>
                  <Input value={imb} onChange={(e) => setImb(e.target.value)} placeholder="00.0" className="h-8 text-xs" />
                </div>
                <div>
                  <Label className="text-[11px]">Estado del CP</Label>
                  <Input value={estComp} onChange={(e) => setEstComp(e.target.value)} placeholder="1" className="h-8 text-xs font-mono" />
                </div>
              </div>
            </div>
          )}

          {/* ENVÍO DIRECTO VÍA API SUNAT TUS (5.9 / 5.7) */}
          <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-indigo-900 dark:text-indigo-200">
                <input
                  type="checkbox"
                  checked={registrarEnSunat && tieneCredenciales}
                  disabled={!tieneCredenciales}
                  onChange={(e) => setRegistrarEnSunat(e.target.checked)}
                  className="rounded border-indigo-300"
                />
                <Globe className="w-4 h-4 text-indigo-600" />
                Registrar directamente en SUNAT SIRE vía API oficial
              </label>

              {registrarEnSunat && tieneCredenciales && (
                <select
                  value={faseEnvio}
                  onChange={(e) => setFaseEnvio(e.target.value as "propuesta" | "preliminar")}
                  className="h-7 text-[11px] rounded-md border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-2 font-medium"
                >
                  <option value="propuesta">En Propuesta</option>
                  <option value="preliminar">En Preliminar</option>
                </select>
              )}
            </div>
            {!tieneCredenciales && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Este cliente no tiene credenciales API/SOL configuradas: se guardará en el registro local de ContaTask.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={submitting} className="bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {submitting ? "Enviando comprobante..." : registrarEnSunat && tieneCredenciales ? "Registrar en ContaTask y SUNAT" : "Guardar en Registro SIRE"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ModalImportarTxtProps {
  open: boolean;
  onClose: () => void;
  cliente?: Cliente;
  periodo: string;
  tipoRegistro: "RCE" | "RVIE";
  importing: boolean;
  onImport: (payload: { txtContent: string; registrarEnSunat: boolean; fase: "propuesta" | "preliminar" }) => Promise<void>;
}

export function ModalImportarTxtMasivoSire({
  open,
  onClose,
  cliente,
  periodo,
  tipoRegistro,
  importing,
  onImport
}: ModalImportarTxtProps) {
  const [txtContent, setTxtContent] = useState("");
  const [fileName, setFileName] = useState("");
  const [registrarEnSunat, setRegistrarEnSunat] = useState(true);
  const [fase, setFase] = useState<"propuesta" | "preliminar">("propuesta");

  const tieneCredenciales = Boolean(cliente?.sunat_client_id && cliente?.usuario_sol);

  const previewRows = useMemo(() => {
    if (!txtContent.trim()) return [];
    const lines = txtContent
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines.filter((l) => {
      const lower = l.toLowerCase();
      return !(lower.includes("fecha de emision") || lower.includes("car sunat") || lower.startsWith("ruc|"));
    });
    return dataLines
      .map((l) => l.split("|"))
      .filter((cols) => cols.length >= 10)
      .map((cols) => ({
        fecha: cols[4] || "-",
        tipo: cols[6] || "01",
        serieNro: `${cols[7] || ""}-${cols[tipoRegistro === "RCE" ? 9 : 8] || ""}`,
        docProveedor: cols[tipoRegistro === "RCE" ? 12 : 11] || "-",
        razonSocial: cols[tipoRegistro === "RCE" ? 13 : 12] || "-",
        total: cols[tipoRegistro === "RCE" ? 24 : 23] || "0.00"
      }));
  }, [txtContent, tipoRegistro]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setTxtContent(String(reader.result || ""));
    };
    reader.readAsText(file, "utf-8");
  };

  const descargarPlantillaTxt = () => {
    const perClean = periodo.replace("-", "");
    const ruc = cliente?.ruc || "20501637506";
    const razon = cliente?.razon_social || "EMPRESA SAC";
    const hoy = "01/" + perClean.slice(4, 6) + "/" + perClean.slice(0, 4);
    const cols = [
      ruc, razon, perClean, "", hoy, "", "01", "F001", "", "00000123", "", "6",
      "20100053455", "PROVEEDOR EJEMPLO S.A.C.",
      "100.00", "18.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00",
      "118.00", "PEN", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""
    ].join("|");
    const blob = new Blob([cols + "\r\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${ruc}-${tipoRegistro === "RVIE" ? "CPF" : "CP"}-${perClean}-1.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txtContent.trim()) return;
    await onImport({
      txtContent,
      registrarEnSunat: registrarEnSunat && tieneCredenciales,
      fase
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100">
              Importar Nuevos Comprobantes Masivamente por TXT ({tipoRegistro})
            </h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        <form onSubmit={handleConfirm} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <p className="text-slate-600 dark:text-slate-300">
              Carga un archivo <code>.txt</code> delimitado por pipes (<code>|</code>) con estructura oficial SIRE SUNAT para agregar comprobantes en lote.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={descargarPlantillaTxt} className="shrink-0 gap-1.5 text-xs">
              <Download className="w-3.5 h-3.5" />
              Plantilla TXT
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label className="font-semibold">Seleccionar archivo .TXT oficial SIRE</Label>
            <input
              type="file"
              accept=".txt"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
            />
            {fileName && <p className="text-[11px] text-emerald-600 font-semibold">Archivo cargado: {fileName}</p>}
          </div>

          <div className="space-y-1">
            <Label className="font-semibold">Contenido TXT (puedes revisar o pegar líneas aquí)</Label>
            <textarea
              rows={5}
              value={txtContent}
              onChange={(e) => setTxtContent(e.target.value)}
              placeholder="Pega aquí las filas separadas por | o selecciona un archivo .txt..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 font-mono text-[11px]"
            />
          </div>

          {previewRows.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-200">Vista previa detectada</span>
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                  {previewRows.length} comprobante(s) listos
                </Badge>
              </div>
              <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-[11px] text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800 sticky top-0">
                    <tr>
                      <th className="p-2">Tipo</th>
                      <th className="p-2">Serie-Nro</th>
                      <th className="p-2">Fecha</th>
                      <th className="p-2">Doc / Razón Social</th>
                      <th className="p-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {previewRows.slice(0, 20).map((r, i) => (
                      <tr key={i}>
                        <td className="p-2 font-mono">{r.tipo}</td>
                        <td className="p-2 font-mono">{r.serieNro}</td>
                        <td className="p-2">{r.fecha}</td>
                        <td className="p-2 truncate max-w-[200px]">{r.docProveedor} - {r.razonSocial}</td>
                        <td className="p-2 text-right font-mono">{r.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-indigo-900 dark:text-indigo-200">
              <input
                type="checkbox"
                checked={registrarEnSunat && tieneCredenciales}
                disabled={!tieneCredenciales}
                onChange={(e) => setRegistrarEnSunat(e.target.checked)}
              />
              <Globe className="w-4 h-4 text-indigo-600" />
              Enviar carga masiva ZIP a API SUNAT SIRE (TUS.io)
            </label>

            {registrarEnSunat && tieneCredenciales && (
              <select
                value={fase}
                onChange={(e) => setFase(e.target.value as "propuesta" | "preliminar")}
                className="h-7 text-[11px] rounded-md border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-2"
              >
                <option value="propuesta">Propuesta (Servicio 5.9)</option>
                <option value="preliminar">Preliminar (Servicio 5.7)</option>
              </select>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={importing || previewRows.length === 0}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold gap-1.5"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              {importing ? "Importando..." : `Importar ${previewRows.length || ""} Comprobante(s)`}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ModalEliminarProps {
  open: boolean;
  comprobante: SireComprobante | null;
  tieneCredenciales: boolean;
  deleting: boolean;
  onClose: () => void;
  onConfirm: (eliminarEnSunat: boolean, fase: "propuesta" | "preliminar") => Promise<void>;
}

export function ModalEliminarComprobanteSire({
  open,
  comprobante,
  tieneCredenciales,
  deleting,
  onClose,
  onConfirm
}: ModalEliminarProps) {
  const tieneCar = Boolean(comprobante?.cod_car);
  const [eliminarEnSunat, setEliminarEnSunat] = useState(false);
  const [fase, setFase] = useState<"propuesta" | "preliminar">("propuesta");

  if (!open || !comprobante) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b pb-3 dark:border-slate-800">
          <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-rose-600" />
            Eliminar Comprobante
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
          <p><strong>Comprobante:</strong> {etiquetaTipoComprobante(comprobante.tipo_comprobante)} {comprobante.serie}-{comprobante.numero}</p>
          <p><strong>Emisor/Doc:</strong> {comprobante.emisor_razon_social || "-"} ({comprobante.emisor_ruc || "-"})</p>
          <p><strong>CAR SUNAT:</strong> <span className="font-mono">{comprobante.cod_car || "Sin CAR"}</span></p>
        </div>

        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
          <label className={`flex items-center gap-2 font-semibold ${tieneCar && tieneCredenciales ? "cursor-pointer text-slate-800 dark:text-slate-200" : "opacity-50 cursor-not-allowed"}`}>
            <input
              type="checkbox"
              disabled={!tieneCar || !tieneCredenciales}
              checked={eliminarEnSunat && tieneCar && tieneCredenciales}
              onChange={(e) => setEliminarEnSunat(e.target.checked)}
            />
            Eliminar también en SUNAT SIRE
          </label>
          {!tieneCar && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              SUNAT exige Código CAR de 27 dígitos para eliminar individualmente por API; se eliminará del registro de ContaTask.
            </p>
          )}
          {eliminarEnSunat && tieneCar && tieneCredenciales && (
            <select
              value={fase}
              onChange={(e) => setFase(e.target.value as "propuesta" | "preliminar")}
              className="w-full h-8 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2"
            >
              <option value="propuesta">Propuesta RCE</option>
              <option value="preliminar">Preliminar RCE</option>
            </select>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={deleting}
            onClick={() => onConfirm(eliminarEnSunat && tieneCar && tieneCredenciales, fase)}
            className="bg-rose-600 hover:bg-rose-700 text-white"
          >
            {deleting ? "Eliminando..." : "Confirmar Eliminación"}
          </Button>
        </div>
      </div>
    </div>
  );
}
