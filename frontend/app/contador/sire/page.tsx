"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import {
  FileText,
  Calculator,
  Users,
  Download,
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Plus,
  Trash2,
  Send,
  Building2,
  Calendar,
  Check,
  Ban,
  ArrowRight,
  ShieldAlert,
  CreditCard,
  MessageSquare,
  FileSpreadsheet,
  HelpCircle,
  Clock,
  Sparkles,
  Info,
  Globe,
  ShieldCheck,
  ExternalLink,
  Lock,
  Eye,
  EyeOff,
  Save,
  Key,
  Server,
  Copy,
  FileCheck2,
  Search,
  Terminal,
  Layers
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useContador } from "@/context/ContadorContext";
import { PasosFinalesTributacion } from "@/components/sire/PasosFinalesTributacion";
import {
  ModalAgregarComprobanteSire,
  ModalImportarTxtMasivoSire,
  ModalEliminarComprobanteSire,
  etiquetaTipoComprobante
} from "@/components/sire/ModalesComprobantesSire";
import {
  api,
  SirePropuesta,
  SireComprobante,
  SireMetricas,
  DeclaracionMensual,
  PeriodoFiscal
} from "@/lib/api";

export default function ContadorSirePage() {
  const { clientes, periodoFiscalActivo, periodosFiscales, loadAllData } = useContador();

  // Estados de Selección y Flujo TO-BE (6 Pasos del Proceso de Tributación 1)
  const [selectedClienteId, setSelectedClienteId] = useState<number | null>(null);
  const [selectedPeriodo, setSelectedPeriodo] = useState<string>(periodoFiscalActivo || "");
  const sireLoadSeqRef = useRef(0);
  const [periodosLocales, setPeriodosLocales] = useState<PeriodoFiscal[]>([]);
  const [periodoSeleccionadoManualmente, setPeriodoSeleccionadoManualmente] = useState<boolean>(false);
  const [pasoActual, setPasoActual] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [mostrarConsolaApi, setMostrarConsolaApi] = useState<boolean>(false);
  const [estadoRce, setEstadoRce] = useState<string | null>(null);
  const [estadoRvie, setEstadoRvie] = useState<string | null>(null);
  const [vencimientoInfo, setVencimientoInfo] = useState<{
    ultimoDigito: string;
    vencimiento?: string;
    vencimientoFormateado?: string;
  } | null>(null);

  // Estados API Directa SUNAT SIRE (Compras RCE / Ventas RVIE)
  const [apiDirectaTipo, setApiDirectaTipo] = useState<"RCE" | "RVIE">("RCE");
  const [apiActionLoading, setApiActionLoading] = useState<string | null>(null);
  const [apiDirectaResult, setApiDirectaResult] = useState<any | null>(null);
  const [apiTicketConsulta, setApiTicketConsulta] = useState<string>("");
  const [apiTicketResult, setApiTicketResult] = useState<any | null>(null);
  const [apiPropuestaComps, setApiPropuestaComps] = useState<any[]>([]);
  const [apiPropuestaLoading, setApiPropuestaLoading] = useState<boolean>(false);
  const [reemplazoModo, setReemplazoModo] = useState<"sistema" | "archivo">("sistema");
  const [reemplazoArchivoNombre, setReemplazoArchivoNombre] = useState<string>("");

  // Estados Liquidación, Comparación SUNAT, Constancia y Registro de Pago
  const [sunatIgvInput, setSunatIgvInput] = useState<string>("");
  const [sunatRentaInput, setSunatRentaInput] = useState<string>("");
  const [coeficienteInput, setCoeficienteInput] = useState<string>("");
  const [comparandoLoading, setComparandoLoading] = useState<boolean>(false);
  const [npsManualInput, setNpsManualInput] = useState<string>("");
  const [ordenDjInput, setOrdenDjInput] = useState<string>("");
  const [notificandoCliente, setNotificandoCliente] = useState<boolean>(false);
  const [observacionPago, setObservacionPago] = useState<string>("");
  const [registrandoPago, setRegistrandoPago] = useState<boolean>(false);

  // Estados SIRE (RCE Compras / RVIE Ventas)
  const [sireTipo, setSireTipo] = useState<"RCE" | "RVIE">("RCE");
  const [sirePropuesta, setSirePropuesta] = useState<SirePropuesta | null>(null);
  const [sireComprobantes, setSireComprobantes] = useState<SireComprobante[]>([]);
  const [sireMetricas, setSireMetricas] = useState<SireMetricas | null>(null);
  const [sireLoading, setSireLoading] = useState<boolean>(false);
  const [sireActionLoading, setSireActionLoading] = useState<boolean>(false);
  const [sireFiltroEstado, setSireFiltroEstado] = useState<string>("TODOS");
  const [sireAmbiente, setSireAmbiente] = useState<"prod" | "beta">("prod");
  const [sireTestingApi, setSireTestingApi] = useState<boolean>(false);
  const [modalSireApiOpen, setModalSireApiOpen] = useState<boolean>(false);
  const [sireApiTestResult, setSireApiTestResult] = useState<any | null>(null);
  const [sireRawApiPayload, setSireRawApiPayload] = useState<any | null>(null);

  // Estados para Modal de Diagnóstico y Edición Rápida de Credenciales
  const [formClientId, setFormClientId] = useState("");
  const [formClientSecret, setFormClientSecret] = useState("");
  const [formUsuarioSol, setFormUsuarioSol] = useState("");
  const [formClaveSol, setFormClaveSol] = useState("");
  const [mostrarClave, setMostrarClave] = useState(false);
  const [guardandoCredenciales, setGuardandoCredenciales] = useState(false);
  const [activeDiagTab, setActiveDiagTab] = useState<"resumen" | "credenciales" | "guia">("resumen");
  const [copiadoTipo, setCopiadoTipo] = useState<string | null>(null);

  // Modal Exclusión SIRE
  const [modalExcluirOpen, setModalExcluirOpen] = useState(false);
  const [comprobanteToExcluir, setComprobanteToExcluir] = useState<SireComprobante | null>(null);
  const [motivoExclusion, setMotivoExclusion] = useState("Gasto personal / no deducible (Art. 44 LIR)");

  // Modales Agregar Comprobante SIRE, Importar TXT Masivo y Eliminar
  const [modalManualOpen, setModalManualOpen] = useState(false);
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [modalImportTxtOpen, setModalImportTxtOpen] = useState(false);
  const [importTxtSubmitting, setImportTxtSubmitting] = useState(false);
  const [modalEliminarOpen, setModalEliminarOpen] = useState(false);
  const [comprobanteToEliminar, setComprobanteToEliminar] = useState<SireComprobante | null>(null);
  const [eliminandoComp, setEliminandoComp] = useState(false);

  // Estados Liquidación Mensual
  const [declaracion, setDeclaracion] = useState<DeclaracionMensual | null>(null);
  const [liqLoading, setLiqLoading] = useState(false);
  const [declarandoLoading, setDeclarandoLoading] = useState(false);

  // Notificaciones & Feedback UI
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const clientesActivos = useMemo(() => {
    return clientes.filter((c) => c.activo !== false && (c.activo as any) !== 0);
  }, [clientes]);

  const clienteSeleccionado = clientesActivos.find((c) => c.id === selectedClienteId) || clientesActivos[0];

  useEffect(() => {
    if (clientesActivos.length > 0) {
      if (!selectedClienteId || !clientesActivos.some((c) => c.id === selectedClienteId)) {
        setSelectedClienteId(clientesActivos[0].id);
      }
    } else if (selectedClienteId !== null) {
      setSelectedClienteId(null);
    }
  }, [clientesActivos, selectedClienteId]);

  // Cargar periodos fiscales desde datos maestros de la base de datos
  useEffect(() => {
    let isMounted = true;
    const periodoActualFallback = () => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    };
    api.getPeriodosFiscales()
      .then((res) => {
        if (!isMounted) return;
        if (res?.periodos && res.periodos.length > 0) {
          setPeriodosLocales(res.periodos);
        } else if (!periodoFiscalActivo) {
          setSelectedPeriodo((prev) => prev || periodoActualFallback());
        }
      })
      .catch((err) => {
        console.warn("Aviso al consultar periodos fiscales en SIRE:", err);
        if (isMounted && !periodoFiscalActivo) {
          setSelectedPeriodo((prev) => prev || periodoActualFallback());
        }
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const listaPeriodos = useMemo(() => {
    return periodosLocales.length > 0 ? periodosLocales : periodosFiscales;
  }, [periodosLocales, periodosFiscales]);

  // Sincronizar selectedPeriodo con el periodo activo de la base de datos
  useEffect(() => {
    if (periodoSeleccionadoManualmente) return;

    if (periodoFiscalActivo) {
      setSelectedPeriodo(periodoFiscalActivo);
    } else if (listaPeriodos.length > 0) {
      const actual = listaPeriodos.find((p) => p.es_actual) || listaPeriodos[0];
      setSelectedPeriodo(actual.codigo);
    }
  }, [periodoFiscalActivo, listaPeriodos, periodoSeleccionadoManualmente]);

  // Agrupar dinámicamente los periodos de la BD por año para el desplegable
  const periodosPorAnio = useMemo(() => {
    if (listaPeriodos.length === 0) return [];

    const grupos: Record<number, PeriodoFiscal[]> = {};
    for (const p of listaPeriodos) {
      if (!grupos[p.anio]) grupos[p.anio] = [];
      grupos[p.anio].push(p);
    }

    const aniosDesc = Object.keys(grupos)
      .map(Number)
      .sort((a, b) => b - a);

    return aniosDesc.map((anio) => ({
      anio,
      periodos: grupos[anio].sort((a, b) => b.mes - a.mes)
    }));
  }, [listaPeriodos]);

  useEffect(() => {
    if (!clienteSeleccionado || !selectedPeriodo) return;
    cargarSire();
    cargarEstadosAmbosLibros();
    cargarLiquidacion();
    cargarVencimientoCliente();
  }, [clienteSeleccionado, selectedPeriodo, sireTipo]);

  useEffect(() => {
    setApiDirectaTipo(sireTipo);
  }, [sireTipo]);

  useEffect(() => {
    if (declaracion) {
      setSunatIgvInput(
        declaracion.calculo_sunat_igv !== undefined && declaracion.calculo_sunat_igv !== null
          ? String(declaracion.calculo_sunat_igv)
          : String(declaracion.igv_determinado ?? 0)
      );
      setSunatRentaInput(
        declaracion.calculo_sunat_renta !== undefined && declaracion.calculo_sunat_renta !== null
          ? String(declaracion.calculo_sunat_renta)
          : String(declaracion.renta_determinada ?? 0)
      );
      setCoeficienteInput(String(declaracion.coeficiente_renta ?? 0.01));
    }
  }, [declaracion]);

  // Sincronizar credenciales del cliente seleccionado con el formulario del modal
  useEffect(() => {
    if (clienteSeleccionado) {
      setFormClientId(clienteSeleccionado.sunat_client_id || "");
      setFormClientSecret(clienteSeleccionado.sunat_client_secret || "");
      setFormUsuarioSol(clienteSeleccionado.usuario_sol || "");
      setFormClaveSol(clienteSeleccionado.clave_sol || "");
    }
  }, [clienteSeleccionado, modalSireApiOpen]);

  const formatFechaTabla = (fecha?: string | null): string => {
    if (!fecha) return "-";
    const raw = String(fecha).trim();
    const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    }
    if (/^\d{2}\/\d{2}\/\d{4}/.test(raw)) {
      return raw.slice(0, 10);
    }
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime())
      ? raw
      : parsed.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" });
  };

  const copiarAlPortapapeles = (texto: string, tipo: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(texto);
    setCopiadoTipo(tipo);
    setTimeout(() => setCopiadoTipo(null), 2500);
  };

  const showNotification = (msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setTimeout(() => setErrorMsg(null), 5000);
    } else {
      setSuccessMsg(msg);
      setTimeout(() => setSuccessMsg(null), 4500);
    }
  };

  const showWarning = (msg: string) => {
    setWarningMsg(msg);
    setTimeout(() => setWarningMsg(null), 8500);
  };

  // ==========================================
  // MÉTODOS SIRE
  // ==========================================
  const cargarSire = async () => {
    if (!clienteSeleccionado || !selectedPeriodo) return;
    const seq = ++sireLoadSeqRef.current;
    setSireLoading(true);
    try {
      const res = await api.getSirePropuesta(clienteSeleccionado.id, selectedPeriodo, sireTipo);
      if (seq !== sireLoadSeqRef.current) return;
      if (res && res.propuesta) {
        setSirePropuesta(res.propuesta);
        setSireComprobantes(res.comprobantes || []);
        setSireMetricas(res.metricas || null);
      } else {
        setSirePropuesta(null);
        setSireComprobantes([]);
        setSireMetricas(null);
      }
    } catch (err: any) {
      if (seq !== sireLoadSeqRef.current) return;
      console.error(err);
    } finally {
      if (seq === sireLoadSeqRef.current) {
        setSireLoading(false);
      }
    }
  };

  const descargarArchivoDesdeBase64 = (archivo: { filename: string; contentType?: string; base64: string }) => {
    const byteChars = atob(archivo.base64);
    const byteArray = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteArray[i] = byteChars.charCodeAt(i);
    }
    const blob = new Blob([byteArray], { type: archivo.contentType || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = archivo.filename || "propuesta_sire.zip";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExtraerSire = async (forzar?: boolean) => {
    if (!clienteSeleccionado) return;
    setSireActionLoading(true);
    setSireRawApiPayload(null);
    try {
      const res = await api.extraerSirePropuesta(clienteSeleccionado.id, selectedPeriodo, sireTipo, {
        ambiente: sireAmbiente,
        forzarApi: Boolean(forzar),
        codTipoArchivo: "0",
        codOrigenEnvio: "2"
      });
      setSireRawApiPayload({
        endpoint: res.urlConsultada,
        statusHttp: res.statusHttp || 200,
        numTicket: res.numTicket,
        estadoTicket: res.estadoTicket,
        totalRegistrosApi: res.totalRegistrosApi ?? 0,
        rawResponse: res.rawResponse
      });
      if (res.archivo?.base64) {
        descargarArchivoDesdeBase64(res.archivo);
      }
      await Promise.all([cargarSire(), cargarEstadosAmbosLibros()]);
      if (res.archivo) {
        showNotification(`Propuesta SIRE descargada (${res.archivo.filename}, ${res.totalRegistrosApi ?? 0} comprobantes).`);
      } else {
        showNotification(
          `Ticket SIRE ${res.numTicket || ""} generado (${res.estadoTicket?.desEstado || "En proceso"}). Vuelve a consultar para descargar el archivo.`
        );
      }
    } catch (err: any) {
      setSireRawApiPayload(err?.payload || { success: false, error: err.message });
      showNotification(err.message || "Error al consultar la API oficial de SUNAT SIRE", true);
    } finally {
      setSireActionLoading(false);
    }
  };

  const handleTestSireApi = async (ambienteTarget?: "prod" | "beta" | React.MouseEvent) => {
    if (!clienteSeleccionado) {
      showNotification("Seleccione un cliente MYPE para ejecutar el diagnóstico.", true);
      return;
    }
    const env = (ambienteTarget === "prod" || ambienteTarget === "beta") ? ambienteTarget : sireAmbiente;
    if (ambienteTarget === "prod" || ambienteTarget === "beta") {
      setSireAmbiente(ambienteTarget);
    }
    setSireTestingApi(true);
    setModalSireApiOpen(true);
    try {
      const res = await api.testSireApiConexion(clienteSeleccionado.id, env);
      setSireApiTestResult(res);
      if (res.conectado) {
        showNotification("Conexión con el servicio Web API SUNAT SIRE validada exitosamente.");
      } else {
        showNotification(res.mensaje || "Diagnóstico de conexión API SUNAT obtenido.", true);
      }
    } catch (err: any) {
      setSireApiTestResult({
        success: false,
        conectado: false,
        modo: "ERROR_CONEXION_SUNAT",
        mensaje: err.message || "Error al conectar con los servidores de SUNAT.",
        error: err.message,
        ambiente: env,
        ruc: clienteSeleccionado?.ruc,
        razonSocial: clienteSeleccionado?.razon_social
      });
      showNotification(err.message || "Error al verificar conexión con la API SUNAT", true);
    } finally {
      setSireTestingApi(false);
    }
  };

  const handleGuardarCredencialesSire = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!clienteSeleccionado) return;
    setGuardandoCredenciales(true);
    try {
      await api.guardarSunatCredenciales(clienteSeleccionado.id, {
        usuario_sol: formUsuarioSol.trim().toUpperCase(),
        clave_sol: formClaveSol.trim(),
        sunat_client_id: formClientId.trim(),
        sunat_client_secret: formClientSecret.trim()
      });
      if (loadAllData) {
        await loadAllData();
      }
      showNotification("Credenciales API SUNAT guardadas exitosamente.");
      setActiveDiagTab("resumen");
      await handleTestSireApi();
    } catch (err: any) {
      showNotification(err.message || "Error al guardar credenciales en SUNAT", true);
    } finally {
      setGuardandoCredenciales(false);
    }
  };

  const handleExcluirConfirm = async () => {
    if (!comprobanteToExcluir) return;
    try {
      const res = await api.excluirSireComprobante(comprobanteToExcluir.id, motivoExclusion, {
        excluirEnSunat: true,
        ambiente: sireAmbiente
      });
      setModalExcluirOpen(false);
      setComprobanteToExcluir(null);
      if (res.warning) {
        showWarning(res.warning);
      } else {
        showNotification(res.message || "Comprobante excluido directamente en SUNAT SIRE.");
      }
      await Promise.all([cargarSire(), cargarLiquidacion()]);
    } catch (err: any) {
      showNotification(err.message || "Error al excluir comprobante", true);
    }
  };

  const handleIncluir = async (comp: SireComprobante) => {
    try {
      const res = await api.incluirSireComprobante(comp.id, {
        incluirEnSunat: true,
        ambiente: sireAmbiente
      });
      if (res.warning) {
        showWarning(res.warning);
      } else {
        showNotification(res.message || "Comprobante reincorporado directamente en SUNAT SIRE.");
      }
      await Promise.all([cargarSire(), cargarLiquidacion()]);
    } catch (err: any) {
      showNotification(err.message || "Error al reincorporar comprobante", true);
    }
  };

  const handleAgregarManualSubmit = async (payload: Record<string, any>) => {
    if (!clienteSeleccionado) return;
    setManualSubmitting(true);
    try {
      const res = await api.agregarSireComprobanteManual(clienteSeleccionado.id, selectedPeriodo, {
        ...payload,
        tipo_registro: sireTipo,
        ambiente: sireAmbiente
      });
      setModalManualOpen(false);
      if (res.sunat?.numTicket) {
        setApiTicketConsulta(res.sunat.numTicket);
        setApiDirectaResult(res.sunat);
      }
      if (res.warning) {
        showWarning(res.warning);
      } else {
        showNotification(res.message || "Comprobante agregado con éxito.");
      }
      await Promise.all([cargarSire(), cargarLiquidacion()]);
    } catch (err: any) {
      showNotification(err.message || "Error al registrar comprobante en SIRE", true);
    } finally {
      setManualSubmitting(false);
    }
  };

  const handleImportarTxtSubmit = async (payload: {
    txtContent: string;
    registrarEnSunat: boolean;
    fase: "propuesta" | "preliminar";
  }) => {
    if (!clienteSeleccionado) return;
    setImportTxtSubmitting(true);
    try {
      const res = await api.importarSireTxt(clienteSeleccionado.id, {
        periodo: selectedPeriodo,
        tipo: sireTipo,
        txtContent: payload.txtContent,
        registrarEnSunat: payload.registrarEnSunat,
        fase: payload.fase,
        ambiente: sireAmbiente
      });
      setModalImportTxtOpen(false);
      if (res.sunat?.numTicket) {
        setApiTicketConsulta(res.sunat.numTicket);
        setApiDirectaResult(res.sunat);
      }
      if (res.warning) {
        showWarning(res.warning);
      } else {
        showNotification(res.message);
      }
      await Promise.all([cargarSire(), cargarLiquidacion()]);
    } catch (err: any) {
      showNotification(err.message || "Error al importar comprobantes TXT", true);
    } finally {
      setImportTxtSubmitting(false);
    }
  };

  const handleEliminarConfirm = async (eliminarEnSunat: boolean, fase: "propuesta" | "preliminar") => {
    if (!comprobanteToEliminar) return;
    setEliminandoComp(true);
    try {
      const res = await api.eliminarSireComprobante(comprobanteToEliminar.id, {
        eliminarEnSunat,
        fase,
        ambiente: sireAmbiente
      });
      setModalEliminarOpen(false);
      setComprobanteToEliminar(null);
      if (res.warning) {
        showWarning(res.warning);
      } else {
        showNotification(res.message);
      }
      await Promise.all([cargarSire(), cargarLiquidacion()]);
    } catch (err: any) {
      showNotification(err.message || "Error al eliminar comprobante", true);
    } finally {
      setEliminandoComp(false);
    }
  };

  const handleConsolidarPropuesta = async () => {
    if (!clienteSeleccionado) return;
    if (!confirm("¿Está seguro de cerrar y consolidar la propuesta final para presentar ante SUNAT?")) return;
    try {
      await api.consolidarSirePropuesta(clienteSeleccionado.id, selectedPeriodo, sireTipo);
      showNotification("Propuesta consolidada y aprobada con éxito en estado FINAL_ACEPTADA.");
      await Promise.all([cargarSire(), cargarEstadosAmbosLibros(), cargarLiquidacion()]);
    } catch (err: any) {
      showNotification(err.message || "Error al consolidar propuesta", true);
    }
  };

  // ==========================================
  // MÉTODOS LIQUIDACIÓN
  // ==========================================
  const cargarLiquidacion = async () => {
    if (!clienteSeleccionado) return;
    setLiqLoading(true);
    try {
      const res = await api.getLiquidacionTributaria(clienteSeleccionado.id, selectedPeriodo);
      setDeclaracion(res.liquidacion || null);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLiqLoading(false);
    }
  };

  const cargarEstadosAmbosLibros = async () => {
    if (!clienteSeleccionado) return;
    try {
      const [rceRes, rvieRes] = await Promise.all([
        api.getSirePropuesta(clienteSeleccionado.id, selectedPeriodo, "RCE").catch(() => null),
        api.getSirePropuesta(clienteSeleccionado.id, selectedPeriodo, "RVIE").catch(() => null)
      ]);
      setEstadoRce(rceRes?.propuesta?.estado || null);
      setEstadoRvie(rvieRes?.propuesta?.estado || null);
    } catch {
      // ignore
    }
  };

  const cargarVencimientoCliente = async () => {
    if (!clienteSeleccionado?.ruc) return;
    try {
      const crono = await api.getVencimientoRuc(clienteSeleccionado.ruc, selectedPeriodo);
      setVencimientoInfo({
        ...crono,
        ultimoDigito: clienteSeleccionado.ruc.slice(-1)
      });
    } catch {
      setVencimientoInfo({
        ultimoDigito: clienteSeleccionado.ruc.slice(-1),
        vencimientoFormateado: "Según cronograma oficial SUNAT"
      });
    }
  };

  const handleCompararConSunat = async () => {
    if (!clienteSeleccionado) return;
    setComparandoLoading(true);
    try {
      const res = await api.compararLiquidacionSunat(clienteSeleccionado.id, selectedPeriodo, {
        calculoSunatIgv: sunatIgvInput,
        calculoSunatRenta: sunatRentaInput,
        coeficienteRenta: coeficienteInput
      });
      setDeclaracion(res.liquidacion);
      showNotification(res.message, res.liquidacion.estado_coincidencia === "DISCREPANCIA");
    } catch (err: any) {
      showNotification(err.message || "Error al comparar con cálculo SUNAT", true);
    } finally {
      setComparandoLoading(false);
    }
  };

  const handleNotificarCliente = async () => {
    if (!clienteSeleccionado) return;
    setNotificandoCliente(true);
    try {
      const res = await api.notificarClienteLiquidacion(clienteSeleccionado.id, selectedPeriodo);
      setDeclaracion(res.declaracion);
      showNotification("Notificación enviada al cliente vía Email y WhatsApp con monto, NPS y fecha límite.");
    } catch (err: any) {
      showNotification(err.message || "Error al notificar al cliente", true);
    } finally {
      setNotificandoCliente(false);
    }
  };

  const handleRegistrarPagoCliente = async (aprobado: boolean) => {
    if (!declaracion) return;
    setRegistrandoPago(true);
    try {
      const res = await api.registrarPagoDeclaracion(declaracion.id, {
        aprobado,
        observacion: observacionPago || undefined
      });
      setDeclaracion(res.declaracion);
      showNotification(res.message, !aprobado);
    } catch (err: any) {
      showNotification(err.message || "Error al registrar comprobante de pago", true);
    } finally {
      setRegistrandoPago(false);
    }
  };

  const handleDeclararYGenerarNps = async () => {
    if (!clienteSeleccionado) return;
    if (!confirm("¿Desea presentar la Declaración Jurada en SUNAT, generar el NPS y preparar la constancia?")) return;
    setDeclarandoLoading(true);
    try {
      const res = await api.declararYGenerarNps(clienteSeleccionado.id, selectedPeriodo, {
        nps: npsManualInput.trim() || undefined,
        numeroOrdenDj: ordenDjInput.trim() || undefined,
        enviarNotificacion: true
      });
      setDeclaracion(res.declaracion);
      showNotification(`¡Declaración Jurada presentada! Orden: ${res.declaracion.numero_orden_dj} | NPS: ${res.declaracion.nps}`);
    } catch (err: any) {
      showNotification(err.message || "Error al registrar declaración", true);
    } finally {
      setDeclarandoLoading(false);
    }
  };

  // ==========================================
  // MÉTODOS API DIRECTA SUNAT SIRE (OFICIAL)
  // ==========================================
  const handleApiAceptarPropuesta = async () => {
    if (!clienteSeleccionado) return;
    setApiActionLoading("aceptar");
    try {
      const res = await api.sireAceptarPropuesta(clienteSeleccionado.id, selectedPeriodo, apiDirectaTipo, sireAmbiente);
      setApiDirectaResult(res);
      if (res.numTicket) setApiTicketConsulta(res.numTicket);
      showNotification(`Propuesta de ${apiDirectaTipo === "RCE" ? "Compras (RCE)" : "Ventas (RVIE)"} enviada para aceptación. Ticket: ${res.numTicket}`);
      await cargarSire();
    } catch (err: any) {
      showNotification(err.message || "Error al aceptar propuesta en SUNAT", true);
    } finally {
      setApiActionLoading(null);
    }
  };

  const handleApiReemplazarPropuesta = async () => {
    if (!clienteSeleccionado) return;
    setApiActionLoading("reemplazar");
    try {
      const res = await api.sireReemplazarPropuesta(clienteSeleccionado.id, selectedPeriodo, apiDirectaTipo, {
        ambiente: sireAmbiente,
        archivoNombre: reemplazoArchivoNombre || undefined
      });
      setApiDirectaResult(res);
      if (res.numTicket) setApiTicketConsulta(res.numTicket);
      showNotification(`Estructura de reemplazo enviada exitosamente a SUNAT SIRE. Ticket: ${res.numTicket}`);
      await cargarSire();
    } catch (err: any) {
      showNotification(err.message || "Error al reemplazar propuesta en SUNAT", true);
    } finally {
      setApiActionLoading(null);
    }
  };

  const handleApiRegistrarPreliminar = async () => {
    if (!clienteSeleccionado) return;
    setApiActionLoading("registrar");
    try {
      const res = await api.sireRegistrarPreliminar(clienteSeleccionado.id, selectedPeriodo, apiDirectaTipo, sireAmbiente);
      setApiDirectaResult(res);
      if (res.numTicket) setApiTicketConsulta(res.numTicket);
      showNotification(`Registro Preliminar generado ante SUNAT. Constancia: ${res.numConstancia || res.numTicket}`);
      await cargarSire();
    } catch (err: any) {
      showNotification(err.message || "Error al registrar preliminar en SUNAT", true);
    } finally {
      setApiActionLoading(null);
    }
  };

  const handleApiConsultarTicket = async (ticketTarget?: string) => {
    if (!clienteSeleccionado) return;
    const ticketToQuery = ticketTarget || apiTicketConsulta;
    if (!ticketToQuery.trim()) {
      showNotification("Ingrese un número de ticket a consultar en SUNAT", true);
      return;
    }
    setApiActionLoading("ticket");
    try {
      const res = await api.sireConsultarTicket(clienteSeleccionado.id, selectedPeriodo, apiDirectaTipo, ticketToQuery.trim(), sireAmbiente);
      setApiTicketResult(res);
      showNotification(`Estado del Ticket ${ticketToQuery}: ${res.desEstado || "PROCESADO"}`);
    } catch (err: any) {
      showNotification(err.message || "Error al consultar estado de ticket", true);
    } finally {
      setApiActionLoading(null);
    }
  };

  const handleApiConsultarPropuestaDirecta = async () => {
    if (!clienteSeleccionado) return;
    setApiPropuestaLoading(true);
    try {
      const res = await api.sireConsultarPropuestaDirecta(clienteSeleccionado.id, selectedPeriodo, apiDirectaTipo, sireAmbiente);
      setApiPropuestaComps(res.comprobantes || []);
      setApiDirectaResult(res);
      showNotification(`Se consultaron ${res.totalRegistros || 0} comprobantes directamente desde la API oficial de SUNAT.`);
    } catch (err: any) {
      setApiDirectaResult(err?.payload || { success: false, error: err.message });
      showNotification(err.message || "Error al consultar comprobantes de la API SUNAT", true);
    } finally {
      setApiPropuestaLoading(false);
    }
  };

  // Filtrado de comprobantes SIRE
  const comprobantesFiltrados = sireComprobantes.filter((c) => {
    if (sireFiltroEstado === "TODOS") return true;
    return c.estado_cruce === sireFiltroEstado;
  });

  return (
    <div>
      <div className="space-y-6 max-w-7xl mx-auto animate-fade-in pb-12">
        {/* ALERTS */}
        {successMsg && (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm font-medium">{successMsg}</span>
          </div>
        )}
        {warningMsg && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="text-sm font-medium">{warningMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm font-medium">{errorMsg}</span>
          </div>
        )}

        {/* 1. CABECERA PRINCIPAL */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5 tracking-tight">
              <Calculator className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              Sistema Integrado de Registros Electrónicos (SIRE)
            </h1>
          </div>

          {/* SELECTORES DE CLIENTE Y PERIODO */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
              <Building2 className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Cliente</span>
                <select
                  value={clienteSeleccionado?.id || ""}
                  onChange={(e) => setSelectedClienteId(Number(e.target.value))}
                  className="bg-transparent text-slate-900 dark:text-slate-100 text-xs font-semibold focus:outline-hidden cursor-pointer max-w-[200px] sm:max-w-[240px] truncate"
                >
                  {clientesActivos.length === 0 ? (
                    <option value="" disabled className="bg-white dark:bg-slate-900 text-slate-500">
                      Sin clientes activos
                    </option>
                  ) : (
                    clientesActivos.map((c) => (
                      <option key={c.id} value={c.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                        {c.razon_social} ({c.ruc})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
              <Calendar className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Periodo Fiscal</span>
                <select
                  value={selectedPeriodo}
                  onChange={(e) => {
                    setPeriodoSeleccionadoManualmente(true);
                    setSelectedPeriodo(e.target.value);
                  }}
                  className="bg-transparent text-slate-900 dark:text-slate-100 text-xs font-semibold focus:outline-hidden cursor-pointer"
                >
                  {periodosPorAnio.length === 0 ? (
                    <option value={selectedPeriodo} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                      {selectedPeriodo}
                    </option>
                  ) : (
                    periodosPorAnio.map(({ anio, periodos }) => (
                      <optgroup
                        key={anio}
                        label={`Ejercicio ${anio}`}
                        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-bold"
                      >
                        {periodos.map((p) => (
                          <option
                            key={p.codigo}
                            value={p.codigo}
                            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-normal"
                          >
                            {p.nombre} {p.es_actual ? "(Actual)" : ""}
                          </option>
                        ))}
                      </optgroup>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* TRIGGER TO-BE: LLEGADA DE FECHA VENCIMIENTOS SEGÚN CRONOGRAMA SUNAT */}
        {clienteSeleccionado && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-slate-900 via-slate-800 to-blue-950 text-white border border-slate-700 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0 text-blue-300">
                <Clock className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-300">
                    Cronograma Oficial SUNAT
                  </span>
                  <Badge className="bg-white/10 text-white border-white/20 text-[10px] font-mono">
                    Último dígito RUC: {vencimientoInfo?.ultimoDigito || clienteSeleccionado.ruc.slice(-1)}
                  </Badge>
                  <Badge className={`text-[10px] font-mono ${estadoRce ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/30" : "bg-slate-700 text-slate-300"}`}>
                    RCE: {estadoRce || "SIN_EXTRAER"}
                  </Badge>
                  <Badge className={`text-[10px] font-mono ${estadoRvie ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/30" : "bg-slate-700 text-slate-300"}`}>
                    RVIE: {estadoRvie || "SIN_EXTRAER"}
                  </Badge>
                </div>
                <p className="text-xs sm:text-sm font-bold text-white">
                  Vencimiento ({selectedPeriodo}):{" "}
                  <span className="text-amber-300">
                    {vencimientoInfo?.vencimientoFormateado || vencimientoInfo?.vencimiento || "Consultar cronograma oficial"}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleTestSireApi()}
                disabled={sireTestingApi}
                className="h-8 text-xs bg-white/10 border-white/20 text-white hover:bg-white/20 dark:hover:bg-white/20 hover:text-white gap-1.5"
              >
                <Globe className={`w-3.5 h-3.5 ${sireTestingApi ? "animate-spin" : ""}`} />
                Conexión API SUNAT
              </Button>
            </div>
          </div>
        )}

        {/* STEPPER GUIADO TO-BE: PROCESO DE TRIBUTACIÓN 1 (6 ETAPAS) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            { num: 1 as const, titulo: "1. Extraer y Cruzar", sub: "Propuesta RCE / RVIE" },
            { num: 2 as const, titulo: "2. Preliminar", sub: "Generar / Modificar" },
            { num: 3 as const, titulo: "3. Propuesta Final", sub: "Libros Electrónicos" },
            { num: 4 as const, titulo: "4. Impuestos", sub: "Calcular y Comparar" },
            { num: 5 as const, titulo: "5. DJ, Constancia y NPS", sub: "Notificar Cliente" },
            { num: 6 as const, titulo: "6. Pago Cliente", sub: "Registrar Voucher" }
          ].map((step) => {
            const active = pasoActual === step.num;
            const completed = pasoActual > step.num;
            return (
              <button
                key={step.num}
                type="button"
                onClick={() => {
                  setPasoActual(step.num);
                  if (step.num >= 4) cargarLiquidacion();
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${active
                  ? "bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-500/20"
                  : completed
                    ? "bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800"
                  }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold">{step.titulo}</span>
                  {completed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                </div>
                <p className={`text-[11px] mt-0.5 truncate ${active ? "text-blue-100" : "text-slate-500 dark:text-slate-400"}`}>
                  {step.sub}
                </p>
              </button>
            );
          })}
        </div>

        {/* ========================================================= */}
        {/* PASO 1 TO-BE: EXTRAER Y CRUZAR PROPUESTA SIRE (RCE/RVIE)  */}
        {/* ========================================================= */}
        {pasoActual === 1 && (
          <div className="space-y-6">
            {/* BARRA DE HERRAMIENTAS SIRE */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setSireTipo("RCE")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${sireTipo === "RCE"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                >
                  RCE (Compras)
                </button>
                <button
                  onClick={() => setSireTipo("RVIE")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${sireTipo === "RVIE"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                >
                  RVIE (Ventas)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleExtraerSire(false)}
                  disabled={sireActionLoading}
                  className="gap-2 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-400"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sireActionLoading ? "animate-spin" : ""}`} />
                  Descargar Propuesta SIRE ({sireTipo})
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setModalManualOpen(true)}
                  className="gap-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar Comprobante
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setModalImportTxtOpen(true)}
                  className="gap-2 border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-400"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  Importar TXT
                </Button>

                {clienteSeleccionado && sirePropuesta && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      api.descargarPlanoSireAutenticado(clienteSeleccionado.id, selectedPeriodo, sireTipo)
                        .catch((e) => showNotification(e.message, true));
                    }}
                    className="gap-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar TXT
                  </Button>
                )}
              </div>
            </div>

            {/* MÉTRICAS DE LA PROPUESTA Y CONCILIACIÓN */}
            {sireMetricas && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border-slate-200 dark:border-slate-800">
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500 uppercase">Total Comprobantes</p>
                        <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                          {sireMetricas.total}
                        </p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950/50 flex items-center justify-center text-blue-600">
                        <FileText className="w-5 h-5" />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      {sireMetricas.coincidentes} coinciden al 100% con el sistema
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-slate-200 dark:border-slate-800">
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500 uppercase">Base Aceptada</p>
                        <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                          S/ {Number(sireMetricas.baseAceptada || 0).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                        </p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600">
                        <Calculator className="w-5 h-5" />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">Importe gravado registrado</p>
                  </CardContent>
                </Card>

                <Card className="border-slate-200 dark:border-slate-800">
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500 uppercase">IGV Aceptado</p>
                        <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                          S/ {Number(sireMetricas.igvAceptado || 0).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                        </p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600">
                        <CreditCard className="w-5 h-5" />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      {sireTipo === "RCE" ? "Crédito fiscal deducible" : "Débito fiscal por ventas"}
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-slate-200 dark:border-slate-800">
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500 uppercase">Tasa de Coincidencia</p>
                        <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                          {sireMetricas.porcentajeCoincidencia}%
                        </p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-950/50 flex items-center justify-center text-amber-600">
                        <Sparkles className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full mt-3 overflow-hidden">
                      <div
                        className="bg-emerald-500 h-full rounded-full transition-all"
                        style={{ width: `${sireMetricas.porcentajeCoincidencia}%` }}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* TABLA DE COMPROBANTES CON CRUCE */}
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-bold">
                      Comprobantes de {sireTipo === "RCE" ? "Compras (RCE)" : "Ventas (RVIE)"} - Periodo {selectedPeriodo}
                    </CardTitle>
                    <CardDescription>
                      Cruce automático contra repositorio digital: identifique discrepancias y excluya compras no deducibles.
                    </CardDescription>
                  </div>

                  {/* FILTROS POR ESTADO DE CRUCE */}
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg overflow-x-auto max-w-full">
                    {[
                      { id: "TODOS", label: "Todos" },
                      { id: "COINCIDE", label: "Coinciden (100%)" },
                      { id: "SOLO_EN_SUNAT", label: "Solo en SUNAT" },
                      { id: "SOLO_EN_SISTEMA", label: "Solo en Sistema" },
                      { id: "DISCREPANCIA_MONTO", label: "Discrepancia" },
                      { id: "EXCLUIDO", label: "Excluidos" }
                    ].map((filtro) => (
                      <button
                        key={filtro.id}
                        onClick={() => setSireFiltroEstado(filtro.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-all ${sireFiltroEstado === filtro.id
                          ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm"
                          : "text-slate-500"
                          }`}
                      >
                        {filtro.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                {sireLoading ? (
                  <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center">
                    <RefreshCw className="w-8 h-8 animate-spin mb-3 text-blue-500" />
                    <p className="text-sm">Cargando registros del SIRE...</p>
                  </div>
                ) : comprobantesFiltrados.length === 0 ? (
                  <div className="p-12 text-center text-slate-400">
                    <Info className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                    <p className="text-sm font-medium">No se registran comprobantes para este filtro o periodo.</p>
                    <p className="text-xs text-slate-500 mt-1">Presione "Extraer Propuesta SIRE SUNAT" para sincronizar.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800 font-semibold uppercase tracking-wider text-[11px]">
                        <tr>
                          <th className="px-4 py-3 text-left">Tipo / Número</th>
                          <th className="px-4 py-3 text-left">Fecha</th>
                          <th className="px-4 py-3 text-left">Emisor / RUC</th>
                          <th className="px-4 py-3 text-right">Base Imponible</th>
                          <th className="px-4 py-3 text-right">IGV</th>
                          <th className="px-4 py-3 text-right">Total</th>
                          <th className="px-4 py-3 text-center">Estado Cruce</th>
                          <th className="px-4 py-3 text-center">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                        {comprobantesFiltrados.map((comp) => (
                          <tr
                            key={comp.id}
                            className={`transition-colors ${comp.estado_cruce === "EXCLUIDO" ? "opacity-60 bg-rose-50/20" : ""
                              }`}
                          >
                            <td className="px-4 py-3 font-medium">
                              <span className="font-mono text-slate-900 dark:text-slate-100">
                                {etiquetaTipoComprobante(comp.tipo_comprobante)}
                              </span>
                              <div className="font-mono text-slate-500 text-[10px]">
                                {comp.serie}-{comp.numero}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap font-mono">{formatFechaTabla(comp.fecha_emision)}</td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-800 dark:text-slate-200 line-clamp-1">
                                {comp.emisor_razon_social || "-"}
                              </div>
                              <div className="font-mono text-slate-500 text-[10px]">{comp.emisor_ruc || "-"}</div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-medium">
                              S/ {(Number.isFinite(Number(comp.base_imponible)) ? Number(comp.base_imponible) : 0).toFixed(2)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-medium text-blue-600 dark:text-blue-400">
                              S/ {(Number.isFinite(Number(comp.igv)) ? Number(comp.igv) : 0).toFixed(2)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                              S/ {(Number.isFinite(Number(comp.monto_total)) ? Number(comp.monto_total) : 0).toFixed(2)}
                            </td>
                            <td className="px-4 py-3 text-center">
                              {comp.estado_cruce === "COINCIDE" ? (
                                <Badge variant="outline" className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 text-[10px]">
                                  Coincide 100%
                                </Badge>
                              ) : comp.estado_cruce === "SOLO_EN_SUNAT" ? (
                                <Badge variant="outline" className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800 text-[10px]">
                                  Solo en SUNAT
                                </Badge>
                              ) : comp.estado_cruce === "SOLO_EN_SISTEMA" ? (
                                <Badge variant="outline" className="bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300 dark:border-sky-800 text-[10px]">
                                  Solo en Sistema
                                </Badge>
                              ) : comp.estado_cruce === "DISCREPANCIA_MONTO" ? (
                                <Badge variant="outline" className="bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border-orange-300 dark:border-orange-800 text-[10px]">
                                  Discrepancia Monto
                                </Badge>
                              ) : comp.estado_cruce === "EXCLUIDO" ? (
                                <Badge variant="outline" className="bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800 text-[10px]">
                                  Excluido
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-[10px]">
                                  {comp.estado_cruce}
                                </Badge>
                              )}
                              {comp.motivo_exclusion && comp.estado_cruce !== "EXCLUIDO" && (
                                <div className="text-[10px] text-slate-500 mt-0.5 max-w-[150px] mx-auto truncate" title={comp.motivo_exclusion}>
                                  {comp.motivo_exclusion}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <div className="inline-flex items-center gap-1.5">
                                {comp.estado_cruce === "EXCLUIDO" ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleIncluir(comp)}
                                    className="h-7 text-[11px] text-emerald-600"
                                  >
                                    Reincorporar
                                  </Button>
                                ) : (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setComprobanteToExcluir(comp);
                                      setModalExcluirOpen(true);
                                    }}
                                    className="h-7 text-[11px] text-amber-600"
                                  >
                                    Excluir
                                  </Button>
                                )}
                                <Button
                                  variant="outline"
                                  size="icon"
                                  title="Eliminar comprobante"
                                  onClick={() => {
                                    setComprobanteToEliminar(comp);
                                    setModalEliminarOpen(true);
                                  }}
                                  className="h-7 w-7 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* COMPUERTA DE DECISIÓN PASO 1: ¿Existen facturas irregulares o faltan? */}
                {/*sirePropuesta && (
                  <div className="mt-5 p-4 rounded-xl border-2 border-dashed border-amber-300 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/20 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          ¿Existen facturas irregulares o faltan comprobantes digitales?
                        </h4>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {sireMetricas && ((sireMetricas.soloSunat ?? 0) + (sireMetricas.discrepancias ?? 0)) > 0
                          ? `Se detectaron ${sireMetricas.soloSunat ?? 0} comprobante(s) solo en SUNAT y ${sireMetricas.discrepancias ?? 0} con discrepancia de monto. Excluye inválidos en la tabla o adjunta recibos faltantes antes de continuar.`
                          : "Todos los comprobantes han sido cruzados con el repositorio digital del cliente. Puedes agregar recibos faltantes o avanzar al Paso 2."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setModalManualOpen(true)}
                        className="border-amber-300 text-amber-800 dark:text-amber-300 gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Sí: Agregar comprobante
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setModalImportTxtOpen(true)}
                        className="border-indigo-300 text-indigo-700 dark:text-indigo-300 gap-1.5"
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        Importar TXT
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => setPasoActual(2)}
                        className="bg-blue-600 text-white gap-1.5 font-semibold"
                      >
                        No / Validado: Generar Preliminar
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                )*/}
              </CardContent>
            </Card>


            <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
              <Button
                size="sm"
                onClick={() => setPasoActual(2)}
                className="bg-blue-600 text-white gap-1.5 font-semibold"
              >
                Generar Preliminar
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* PASOS 2 AL 6 DEL FLUJO TO-BE DE TRIBUTACIÓN 1             */}
        {/* ========================================================= */}
        {pasoActual >= 2 && (
          <PasosFinalesTributacion
            pasoActual={pasoActual}
            setPasoActual={setPasoActual}
            clienteSeleccionado={clienteSeleccionado}
            selectedPeriodo={selectedPeriodo}
            sireTipo={sireTipo}
            setSireTipo={setSireTipo}
            sirePropuesta={sirePropuesta}
            estadoRce={estadoRce}
            estadoRvie={estadoRvie}
            declaracion={declaracion}
            liqLoading={liqLoading}
            declarandoLoading={declarandoLoading}
            apiActionLoading={apiActionLoading}
            apiDirectaResult={apiDirectaResult}
            apiTicketConsulta={apiTicketConsulta}
            setApiTicketConsulta={setApiTicketConsulta}
            apiTicketResult={apiTicketResult}
            reemplazoModo={reemplazoModo}
            setReemplazoModo={setReemplazoModo}
            reemplazoArchivoNombre={reemplazoArchivoNombre}
            setReemplazoArchivoNombre={setReemplazoArchivoNombre}
            sunatIgvInput={sunatIgvInput}
            setSunatIgvInput={setSunatIgvInput}
            sunatRentaInput={sunatRentaInput}
            setSunatRentaInput={setSunatRentaInput}
            coeficienteInput={coeficienteInput}
            setCoeficienteInput={setCoeficienteInput}
            comparandoLoading={comparandoLoading}
            npsManualInput={npsManualInput}
            setNpsManualInput={setNpsManualInput}
            ordenDjInput={ordenDjInput}
            setOrdenDjInput={setOrdenDjInput}
            notificandoCliente={notificandoCliente}
            observacionPago={observacionPago}
            setObservacionPago={setObservacionPago}
            registrandoPago={registrandoPago}
            copiadoTipo={copiadoTipo}
            copiarAlPortapapeles={copiarAlPortapapeles}
            onAceptarPreliminar={handleApiAceptarPropuesta}
            onReemplazarPropuesta={handleApiReemplazarPropuesta}
            onConsultarTicket={() => handleApiConsultarTicket()}
            onConsolidarFinal={handleConsolidarPropuesta}
            onRegistrarPreliminarSunat={handleApiRegistrarPreliminar}
            onDescargarPlano={async () => {
              if (!clienteSeleccionado) return;
              try {
                await api.descargarPlanoSireAutenticado(clienteSeleccionado.id, selectedPeriodo, sireTipo);
              } catch (err: any) {
                showNotification(err.message || "Error al descargar archivo plano SIRE", true);
              }
            }}
            onRecalcularLiquidacion={cargarLiquidacion}
            onCompararConSunat={handleCompararConSunat}
            onDeclararYGenerarNps={handleDeclararYGenerarNps}
            onNotificarCliente={handleNotificarCliente}
            onRegistrarPagoCliente={handleRegistrarPagoCliente}
            showNotification={showNotification}
          />
        )}

        {/* ========================================================================= */}
        {/* CONSOLA TÉCNICA COLAPSABLE: API DIRECTA SUNAT SIRE Y TICKETS             */}
        {/* ========================================================================= */}
        {mostrarConsolaApi && (
          <div className="space-y-4 animate-fade-in">
            <Card className="border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900">
              <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-sm font-bold flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
                      <Terminal className="w-4 h-4" />
                      Consola Técnica API SUNAT SIRE ({apiDirectaTipo} — {selectedPeriodo})
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Diagnóstico directo de propuesta en vivo, consulta de tickets asíncronos y payloads SUNAT.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSireAmbiente("prod")}
                        className={`px-2.5 py-1 rounded-md ${sireAmbiente === "prod" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-400"}`}
                      >
                        Producción
                      </button>
                      <button
                        type="button"
                        onClick={() => setSireAmbiente("beta")}
                        className={`px-2.5 py-1 rounded-md ${sireAmbiente === "beta" ? "bg-amber-600 text-white" : "text-slate-600 dark:text-slate-400"}`}
                      >
                        BETA
                      </button>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleApiConsultarPropuestaDirecta}
                      disabled={apiPropuestaLoading}
                      className="text-xs gap-1.5"
                    >
                      <Search className={`w-3.5 h-3.5 ${apiPropuestaLoading ? "animate-spin" : ""}`} />
                      Consultar en vivo SUNAT
                    </Button>
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={apiTicketConsulta}
                        onChange={(e) => setApiTicketConsulta(e.target.value)}
                        placeholder="N° Ticket SUNAT"
                        className="h-8 w-40 text-xs font-mono"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleApiConsultarTicket()}
                        disabled={apiActionLoading === "ticket"}
                        className="text-xs"
                      >
                        Consultar Ticket
                      </Button>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                {apiTicketResult && (
                  <div className="p-3 rounded-lg bg-slate-950 text-emerald-300 font-mono text-xs overflow-x-auto">
                    <p className="font-bold text-emerald-400 mb-1">Resultado Ticket SUNAT:</p>
                    <pre>{JSON.stringify(apiTicketResult, null, 2)}</pre>
                  </div>
                )}

                {apiDirectaResult && (
                  <div className="p-3 rounded-lg bg-slate-950 text-slate-200 font-mono text-xs overflow-x-auto max-h-60 overflow-y-auto">
                    <p className="font-bold text-indigo-400 mb-1">Última Respuesta API Directa:</p>
                    <pre>{JSON.stringify(apiDirectaResult, null, 2)}</pre>
                  </div>
                )}

                {apiPropuestaComps.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-72 overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 sticky top-0">
                        <tr>
                          <th className="p-2.5">Emisión</th>
                          <th className="p-2.5">Tipo</th>
                          <th className="p-2.5">Serie-Número</th>
                          <th className="p-2.5">Contraparte</th>
                          <th className="p-2.5 text-right">Base</th>
                          <th className="p-2.5 text-right">IGV</th>
                          <th className="p-2.5 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {apiPropuestaComps.slice(0, 50).map((comp: any, idx: number) => (
                          <tr key={idx}>
                            <td className="p-2.5 whitespace-nowrap font-mono">{formatFechaTabla(comp.fecEmision || comp.fecha_emision)}</td>
                            <td className="p-2.5 font-mono">{comp.codTipoCpe || comp.codTipoCDP || comp.tipo_comprobante || "-"}</td>
                            <td className="p-2.5 font-mono">
                              {(comp.numSerie || comp.numSerieCDP || comp.serie || "")}-{(comp.numCpe || comp.numCDP || comp.numero || "")}
                            </td>
                            <td className="p-2.5 truncate max-w-[220px]">
                              {comp.nomRazonSocial || comp.nomRazonSocialProveedor || comp.nomRazonSocialCliente || comp.emisor_razon_social || "-"}
                            </td>
                            <td className="p-2.5 text-right">
                              S/ {Number(comp.mtoBiGravada ?? comp.base_imponible ?? 0).toFixed(2)}
                            </td>
                            <td className="p-2.5 text-right">
                              S/ {Number(comp.mtoIgv ?? comp.igv ?? 0).toFixed(2)}
                            </td>
                            <td className="p-2.5 text-right font-bold text-slate-900 dark:text-slate-100">
                              S/ {Number(comp.mtoTotal ?? comp.monto_total ?? 0).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL: EXCLUIR COMPROBANTE NO DEDUCIBLE                   */}
      {/* ========================================================= */}
      {modalExcluirOpen && comprobanteToExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Ban className="w-5 h-5 text-rose-600" />
                Excluir Comprobante del Registro
              </h3>
              <button
                onClick={() => setModalExcluirOpen(false)}
                className="text-slate-400"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1 text-xs">
              <p>
                <strong>Comprobante:</strong> {comprobanteToExcluir.serie}-{comprobanteToExcluir.numero}
              </p>
              <p>
                <strong>Emisor:</strong> {comprobanteToExcluir.emisor_razon_social} ({comprobanteToExcluir.emisor_ruc})
              </p>
              <p>
                <strong>Monto Total:</strong> S/ {Number(comprobanteToExcluir.monto_total).toFixed(2)} (IGV: S/ {Number(comprobanteToExcluir.igv).toFixed(2)})
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Motivo de Exclusión / Irregularidad</Label>
              <select
                value={motivoExclusion}
                onChange={(e) => setMotivoExclusion(e.target.value)}
                className="w-full text-xs rounded-lg p-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Gasto personal / no deducible (Art. 44 LIR)">Gasto personal / no deducible (Art. 44 LIR)</option>
                <option value="Comprobante no corresponde al giro del negocio">Comprobante no corresponde al giro del negocio</option>
                <option value="Comprobante anulado en origen por el proveedor">Comprobante anulado en origen por el proveedor</option>
                <option value="Factura duplicada o registrada indebidamente">Factura duplicada o registrada indebidamente</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setModalExcluirOpen(false)}>
                Cancelar
              </Button>
              <Button size="sm" onClick={handleExcluirConfirm} className="bg-rose-600 text-white">
                Confirmar Exclusión
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODALES: AGREGAR COMPROBANTE, IMPORTAR TXT MASIVO, ELIMINAR */}
      {/* ========================================================= */}
      <ModalAgregarComprobanteSire
        open={modalManualOpen}
        onClose={() => setModalManualOpen(false)}
        cliente={clienteSeleccionado}
        periodo={selectedPeriodo}
        tipoRegistro={sireTipo}
        submitting={manualSubmitting}
        onSubmit={handleAgregarManualSubmit}
      />

      <ModalImportarTxtMasivoSire
        open={modalImportTxtOpen}
        onClose={() => setModalImportTxtOpen(false)}
        cliente={clienteSeleccionado}
        periodo={selectedPeriodo}
        tipoRegistro={sireTipo}
        importing={importTxtSubmitting}
        onImport={handleImportarTxtSubmit}
      />

      <ModalEliminarComprobanteSire
        open={modalEliminarOpen}
        comprobante={comprobanteToEliminar}
        tieneCredenciales={Boolean(clienteSeleccionado?.sunat_client_id && clienteSeleccionado?.usuario_sol)}
        deleting={eliminandoComp}
        onClose={() => {
          setModalEliminarOpen(false);
          setComprobanteToEliminar(null);
        }}
        onConfirm={handleEliminarConfirm}
      />

      {/* ========================================================= */}
      {/* MODAL: DIAGNÓSTICO Y CONEXIÓN API SUNAT SIRE             */}
      {/* ========================================================= */}

      {modalSireApiOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in zoom-in-95">
            {/* Header Sticky */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-slate-50/70 dark:bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/80 flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-xs shrink-0">
                  <Globe className={`w-5 h-5 ${sireTestingApi ? "animate-spin" : ""}`} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    Diagnóstico del Servicio Web API SUNAT SIRE
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {clienteSeleccionado ? `${clienteSeleccionado.ruc} • ${clienteSeleccionado.razon_social}` : "Sin cliente seleccionado"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalSireApiOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 transition-colors"
                title="Cerrar modal"
              >
                ✕
              </button>
            </div>

            {/* Sub-nav / Selector de Pestañas y Ambiente */}
            <div className="flex flex-wrap items-center justify-between px-4 sm:px-5 pt-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 gap-2">
              <div className="flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setActiveDiagTab("resumen")}
                  className={`pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors ${activeDiagTab === "resumen"
                    ? "border-blue-600 text-blue-600 dark:text-blue-400"
                    : "border-transparent text-slate-500"
                    }`}
                >
                  Diagnóstico y Estado
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDiagTab("guia")}
                  className={`pb-2.5 px-2 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${activeDiagTab === "guia"
                    ? "border-blue-600 text-blue-600 dark:text-blue-400"
                    : "border-transparent text-slate-500"
                    }`}
                >
                  <Info className="w-3.5 h-3.5" />
                  Manual SUNAT
                </button>
              </div>

            </div>

            {/* Contenido con Scroll */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
              {/* ESTADO: EN PROCESO DE PRUEBA */}
              {sireTestingApi && (
                <div className="p-6 rounded-2xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 text-center space-y-4 animate-in fade-in">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-600/10 dark:bg-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
                    <RefreshCw className="w-6 h-6 animate-spin" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                      Ejecutando Diagnóstico de Conectividad Oficial
                    </h4>
                    <p className="text-slate-500 dark:text-slate-400 text-xs mt-1">
                      Conectando con servidores de SUNAT...
                    </p>
                  </div>
                  <div className="max-w-md mx-auto space-y-2.5 text-left pt-2 text-xs">
                    <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600 animate-ping" />
                      <span>1. Validando Client ID y Client Secret registrados</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-400" />
                      <span>2. Autenticando con servidor OAuth 2.0 (api-seguridad.sunat.gob.pe)</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-500">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                      <span>3. Verificando alcance SIRE y disponibilidad de propuesta</span>
                    </div>
                  </div>
                </div>
              )}

              {/* PESTAÑA 1: DIAGNÓSTICO Y ESTADO */}
              {!sireTestingApi && activeDiagTab === "resumen" && (
                <div className="space-y-4">
                  {/* Tarjeta de Estado Principal */}
                  {sireApiTestResult ? (
                    <div
                      className={`p-4 rounded-xl border ${sireApiTestResult.conectado
                        ? "bg-emerald-50/80 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800"
                        : sireApiTestResult.modo === "SIN_CREDENCIALES_API" || sireApiTestResult.modo === "SIN_CREDENCIALES_SOL"
                          ? "bg-amber-50/80 border-amber-200 dark:bg-amber-950/30 dark:border-amber-800"
                          : "bg-rose-50/80 border-rose-200 dark:bg-rose-950/30 dark:border-rose-800"
                        }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          {sireApiTestResult.conectado ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                          ) : (
                            <AlertTriangle
                              className={`w-5 h-5 mt-0.5 shrink-0 ${sireApiTestResult.modo?.includes("SIN_CREDENCIALES")
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-rose-600 dark:text-rose-400"
                                }`}
                            />
                          )}
                          <div>
                            <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                              {sireApiTestResult.conectado
                                ? "Conexión Activa y Validada con SUNAT"
                                : sireApiTestResult.modo === "SIN_CREDENCIALES_API"
                                  ? "Credenciales Web API No Configuradas"
                                  : sireApiTestResult.modo === "SIN_CREDENCIALES_SOL"
                                    ? "Credenciales Clave SOL Incompletas"
                                    : "Falla de Autenticación con SUNAT"}
                            </span>
                            <p className="mt-1 text-slate-700 dark:text-slate-300 leading-relaxed text-xs">
                              {sireApiTestResult.mensaje}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Interpretación Técnica y Consejos en caso de error */}
                      {!sireApiTestResult.conectado && (
                        <div className="mt-3 pt-3 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px] space-y-1.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Diagnóstico y Recomendación:
                          </span>
                          {sireApiTestResult.error?.includes("invalid_grant") || sireApiTestResult.mensaje?.includes("invalid_grant") ? (
                            <p className="text-slate-600 dark:text-slate-400">
                              SUNAT reportó <strong>invalid_grant</strong>. Esto significa que el Usuario SOL o la Clave SOL son incorrectos, o que el usuario secundario no cuenta con permisos para el sistema SIRE en SOL.
                            </p>
                          ) : sireApiTestResult.error?.includes("invalid_client") || sireApiTestResult.mensaje?.includes("invalid_client") ? (
                            <p className="text-slate-600 dark:text-slate-400">
                              SUNAT reportó <strong>invalid_client</strong>. El Client ID o Client Secret no coinciden con la aplicación registrada en el portal SOL para este RUC.
                            </p>
                          ) : sireApiTestResult.error?.includes("timeout") || sireApiTestResult.mensaje?.includes("espera agotado") ? (
                            <p className="text-slate-600 dark:text-slate-400">
                              Los servidores de SUNAT no respondieron dentro del tiempo de espera de 8 segundos. Suele ocurrir en fechas de vencimiento tributario. Puedes reintentar o usar el ambiente Beta.
                            </p>
                          ) : sireApiTestResult.modo?.includes("SIN_CREDENCIALES") ? (
                            <p className="text-slate-600 dark:text-slate-400">
                              Puedes ingresar y guardar el Client ID y Client Secret directamente en la pestaña <strong>Configurar Credenciales</strong> arriba.
                            </p>
                          ) : (
                            <p className="text-slate-600 dark:text-slate-400">
                              Detalle técnico: {sireApiTestResult.error || sireApiTestResult.mensaje}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                      <p className="text-slate-600 dark:text-slate-300">
                        Presione <strong>Reintentar Diagnóstico</strong> para consultar el estado en vivo de la API SUNAT.
                      </p>
                    </div>
                  )}

                  {/* Ficha Técnica de la Conexión */}
                  <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1.5">
                      <Server className="w-3.5 h-3.5 text-blue-600" />
                      Ficha Técnica de Conexión
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
                        <span className="text-[10px] text-slate-400 font-medium block">Contribuyente</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono truncate block">
                          {clienteSeleccionado?.ruc} - {clienteSeleccionado?.razon_social}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
                        <span className="text-[10px] text-slate-400 font-medium block">Servidor OAuth 2.0</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300 truncate block">
                          api-seguridad.sunat.gob.pe
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
                        <span className="text-[10px] text-slate-400 font-medium block">Endpoint SIRE</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300 truncate block">
                          {sireAmbiente === "beta" ? "api-sire-beta.sunat.gob.pe" : "api-sire.sunat.gob.pe"}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70">
                        <span className="text-[10px] text-slate-400 font-medium block">Estado de Credenciales</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          {clienteSeleccionado?.sunat_client_id ? (
                            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                              ✓ Client ID Registrado
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                              ⚠ Client ID Pendiente
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    {sireApiTestResult?.tokenValidoHasta && (
                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/60">
                        <span className="text-slate-600 dark:text-slate-300 font-medium">Token Vigente Hasta:</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                          {new Date(sireApiTestResult.tokenValidoHasta).toLocaleString("es-PE")}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Acceso rápido a credenciales si faltan */}
                  {(!clienteSeleccionado?.sunat_client_id || !clienteSeleccionado?.usuario_sol) && (
                    <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                          ¿Faltan configurar credenciales de la API SUNAT?
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          Puede ingresar el Client ID, Client Secret y Clave SOL directamente aquí.
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveDiagTab("credenciales")}
                        className="text-xs shrink-0 bg-white dark:bg-slate-900"
                      >
                        <Lock className="w-3.5 h-3.5 mr-1 text-blue-600" />
                        Configurar Ahora
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* PESTAÑA 2: CONFIGURAR CREDENCIALES SOL Y API (Inline Editor) */}
              {!sireTestingApi && activeDiagTab === "credenciales" && (
                <form onSubmit={handleGuardarCredencialesSire} className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/40 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-blue-600" />
                      Credenciales de Integración Directa con SUNAT
                    </p>
                    Estas credenciales permiten a ContaTask comunicarse de forma segura con la API REST oficial de SUNAT para consultar compras y ventas en vivo.
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">RUC del Contribuyente</Label>
                        <Input
                          type="text"
                          value={clienteSeleccionado?.ruc || ""}
                          disabled
                          className="bg-slate-100 dark:bg-slate-800/80 font-mono text-xs cursor-not-allowed"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Razón Social</Label>
                        <Input
                          type="text"
                          value={clienteSeleccionado?.razon_social || ""}
                          disabled
                          className="bg-slate-100 dark:bg-slate-800/80 text-xs truncate cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Usuario SOL (Secundario o Principal) *</Label>
                        <Input
                          type="text"
                          placeholder="Ej. MODDATOS"
                          value={formUsuarioSol}
                          onChange={(e) => setFormUsuarioSol(e.target.value.toUpperCase())}
                          required
                          className="font-mono text-xs uppercase"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Clave SOL *</Label>
                        <div className="relative">
                          <Input
                            type={mostrarClave ? "text" : "password"}
                            placeholder="••••••••"
                            value={formClaveSol}
                            onChange={(e) => setFormClaveSol(e.target.value)}
                            required
                            className="font-mono text-xs pr-9"
                          />
                          <button
                            type="button"
                            onClick={() => setMostrarClave(!mostrarClave)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                          >
                            {mostrarClave ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-medium">SUNAT Client ID (Servicios Web)</Label>
                        <span className="text-[10px] text-slate-400">Generado en SOL</span>
                      </div>
                      <Input
                        type="text"
                        placeholder="Ej. 7c4e9f1a-b32d-4f8a-912c-0e5a6f7b8c9d"
                        value={formClientId}
                        onChange={(e) => setFormClientId(e.target.value)}
                        className="font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-medium">SUNAT Client Secret (Servicios Web)</Label>
                        <span className="text-[10px] text-slate-400">Generado en SOL</span>
                      </div>
                      <Input
                        type="password"
                        placeholder="••••••••••••••••••••••••••••••••"
                        value={formClientSecret}
                        onChange={(e) => setFormClientSecret(e.target.value)}
                        className="font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveDiagTab("resumen")}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={guardandoCredenciales}
                      className="bg-blue-600 text-white gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {guardandoCredenciales ? "Guardando y Probando..." : "Guardar y Probar Conexión"}
                    </Button>
                  </div>
                </form>
              )}

              {/* PESTAÑA 3: GUÍA PASO A PASO SUNAT SOL */}
              {!sireTestingApi && activeDiagTab === "guia" && (
                <div className="space-y-3.5">
                  <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 space-y-1">
                    <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-blue-600" />
                      ¿Cómo obtener el Client ID y Client Secret en el portal SOL?
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      SUNAT exige que cada contribuyente registre una aplicación autorizada para consumir los servicios web de SIRE mediante OAuth 2.0.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">1</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">Acceder a SUNAT Operaciones en Línea</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 text-[11px] pl-7">
                        Ingrese a <a href="https://www.sunat.gob.pe" target="_blank" rel="noreferrer" className="text-blue-600 underline font-semibold">sunat.gob.pe</a> &gt; <strong>Mis Trámites y Consultas</strong> con su RUC, Usuario y Clave SOL.
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">2</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">Ir a Credenciales de Servicios Web</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 text-[11px] pl-7">
                        En el menú lateral, diríjase a: <strong>Empresas &gt; Credenciales de Servicios Web &gt; Registro de Aplicaciones</strong>.
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">3</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">Registrar la Aplicación ContaTask</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 text-[11px] pl-7">
                        Haga clic en <strong>"Registrar Aplicación"</strong>. Escriba <em>ContaTask SIRE</em> en el nombre, ingrese una URL de retorno y en la lista de alcances (scopes), marque la casilla <strong>"SIRE"</strong> (Sistema Integrado de Registros Electrónicos).
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">4</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">Copiar Client ID y Client Secret</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 text-[11px] pl-7">
                        Copie ambos valores generados y péguelos en la pestaña <strong>Clave Sol</strong> en el Directorio de Clientes.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Sticky */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 shrink-0 flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleTestSireApi()}
                disabled={sireTestingApi || !clienteSeleccionado}
                className="text-xs gap-1.5 bg-white dark:bg-slate-900"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sireTestingApi ? "animate-spin" : ""}`} />
                Reintentar Diagnóstico
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setModalSireApiOpen(false)}
                  className="text-xs"
                >
                  Cerrar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
