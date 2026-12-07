import React, { useState, useEffect, useRef } from "react";
import RecepcionCliente from "./RecepcionCliente";
import PagoProveedorModal, { costoItemProveedor, pagadoItemProveedor } from "./PagoProveedorModal";
import { createPortal } from "react-dom";
import { 
  Wrench, 
  User, 
  Car, 
  Coins, 
  Search, 
  Plus, 
  CheckCircle, 
  Trash2, 
  Clock, 
  UserCheck,
  DollarSign,
  X,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  ShoppingBag,
  Zap,
  Printer,
  TrendingUp,
  Receipt,
  FileSpreadsheet,
  Calculator,
  FileText
} from "lucide-react";
import { formatMoney, getLocalStorage, setLocalStorage, setTenantLocalStorage, formatNumero } from "../utils/storage";
import { calcOrderCommission, laborComisiona, findPreviousOrderForPlate, getMissingExternalCosts, getWarrantyPenalty } from "../utils/workshopCalc";
import { syncKeyToCloud } from "../utils/supabase";
import { findVehiclesForClient } from "../utils/vehicleHelpers";
import { DEFAULT_BRANDING, getCleanBranding, drawCanvasHeader, applyDocumentTheme, themeHtmlDocument } from "../utils/branding";
import ClientVehiclesModal from "./ClientVehiclesModal";
import ExpressQuoteModal from "./ExpressQuoteModal";
import ServicePackagesManager, { aplicarPaqueteAPresupuesto, paqueteDesdePresupuesto, getTotalesPaquete } from "./ServicePackages";
import { jsPDF } from "jspdf";
import { AutorizacionClienteModal, RegistrosNoAutorizados } from "./AutorizacionClienteModal";
import { totalesPresupuesto, filtrarPresupuesto, crearRegistroNoAutorizado, lineasDePresupuesto } from "../utils/cotizaciones";
import { getPasosActivos, getSiguientePaso } from "../utils/pasosOrdenes";
import { useEsMovil, leerEncargoMovil, borrarEncargosMovil } from "../utils/movil";
import { puedeCrearOrdenes } from "../utils/permisosOrdenes";

const prefixesList = ["P", "A", "MI", "CD", "C", "M", "DIS"];

const parsePlate = (plateStr) => {
  if (!plateStr) return { prefix: "P", number: "" };
  for (const pref of prefixesList) {
    if (plateStr.startsWith(`${pref}-`)) {
      return { prefix: pref, number: plateStr.slice(pref.length + 1) };
    }
  }
  return { prefix: "Extranjera", number: plateStr };
};

const TALLER_STATUSES = [
  "En recepción",
  "En proceso de diagnóstico y presupuesto",
  "En espera de autorización",
  "En proceso de reparación",
  "En período de prueba y control de calidad",
  "En proceso de lavado",
  "Revisión antes de entrega",
  "Listo para entrega",
  "Entregado"
];

const REVISION_ITEMS_DEF = [
  { key: "nivelesFluidos", label: "Niveles y fluidos generales", icon: "💧" },
  { key: "aceiteMotor", label: "Aceite de motor", icon: "🛢️" },
  { key: "refrigerante", label: "Refrigerante (Coolant)", icon: "🌡️" },
  { key: "liquidoFrenos", label: "Líquido de frenos", icon: "🛑" },
  { key: "liquidoLimpiabrisas", label: "Líquido de limpiabrisas", icon: "🌧️" },
  { key: "torqueLlantas", label: "Torque y apriete de llantas y piezas trabajadas", icon: "🔧" },
  { key: "presionNeumaticos", label: "Presión de neumáticos", icon: "🛞" },
  { key: "pruebaRuta", label: "Prueba en ruta", icon: "🚗" },
  { key: "estampitaServicio", label: "Estampita de servicio", icon: "🏷️" },
  { key: "reseteoTablero", label: "Reseteo de servicio en tablero", icon: "📊" },
  { key: "sistemaIluminacion", label: "Sistema de iluminación sin luces quemadas", icon: "💡" },
  { key: "copaSeguridadHerramientas", label: "Copa de seguridad y herramientas del vehículo en su lugar", icon: "🔑" },
  { key: "vehiculoLimpio", label: "Vehículo limpio y libre de herramientas", icon: "✨" }
];

const warningLightsDef = [
  { id: "engine", label: "Check Engine", color: "#f59e0b", glow: "rgba(245, 158, 11, 0.4)", icon: "⚠️" },
  { id: "oil", label: "Presión Aceite", color: "#ef4444", glow: "rgba(239, 68, 68, 0.4)", icon: "🛢️" },
  { id: "battery", label: "Batería", color: "#ef4444", glow: "rgba(239, 68, 68, 0.4)", icon: "🔋" },
  { id: "brakes", label: "Frenos", color: "#ef4444", glow: "rgba(239, 68, 68, 0.4)", icon: "🛑" },
  { id: "temp", label: "Temperatura", color: "#ef4444", glow: "rgba(239, 68, 68, 0.4)", icon: "🌡️" },
  { id: "abs", label: "Sistema ABS", color: "#f59e0b", glow: "rgba(245, 158, 11, 0.4)", icon: "⚠️ ABS" },
  { id: "airbag", label: "Bolsa Aire", color: "#ef4444", glow: "rgba(239, 68, 68, 0.4)", icon: "🎈" },
  { id: "tpms", label: "Presión Llantas", color: "#f59e0b", glow: "rgba(245, 158, 11, 0.4)", icon: "⚙️🛞" },
  { id: "traction", label: "Ctrl Tracción", color: "#f59e0b", glow: "rgba(245, 158, 11, 0.4)", icon: "🚗💨" },
  { id: "steering", label: "Dir Asistida", color: "#ef4444", glow: "rgba(239, 68, 68, 0.4)", icon: "☸️" },
  { id: "brakewear", label: "Desgaste Pastilla", color: "#f59e0b", glow: "rgba(245, 158, 11, 0.4)", icon: "⭕" },
  { id: "coolant", label: "Refrigerante", color: "#3b82f6", glow: "rgba(59, 130, 246, 0.4)", icon: "💧" }
];

const defaultChecklistItems = [
  { id: "wipers", label: "Limpiaparabrisas" },
  { id: "horn", label: "Bocina / Claxon" },
  { id: "ac", label: "Aire Acondicionado" },
  { id: "headlights", label: "Luces Principales" },
  { id: "brakelights", label: "Luces de Freno" },
  { id: "turnsignals", label: "Luces Direccionales" },
  { id: "tires", label: "Llantas / Neumáticos" },
  { id: "brakefluid", label: "Líquido de Frenos" },
  { id: "engineoil", label: "Aceite de Motor" },
  { id: "battery", label: "Batería / Bornes" },
  { id: "mirrors", label: "Retrovisores / Vidrios" },
  { id: "suspension", label: "Suspensión" }
];

const getStatusStyle = (estado) => {
  switch (estado) {
    case "En recepción":
    case "En período de prueba y control de calidad":
      return {
        backgroundColor: "var(--color-primary-glow)",
        color: "var(--color-primary)",
        borderColor: "rgba(59, 130, 246, 0.3)"
      };
    case "En proceso de diagnóstico y presupuesto":
    case "En proceso de reparación":
      return {
        backgroundColor: "var(--color-warning-glow)",
        color: "var(--color-warning)",
        borderColor: "rgba(245, 158, 11, 0.3)"
      };
    case "En espera de autorización":
      return {
        backgroundColor: "var(--color-secondary-glow)",
        color: "var(--color-secondary)",
        borderColor: "rgba(168, 85, 247, 0.3)"
      };
    case "En proceso de lavado":
    case "Entregado":
      return {
        backgroundColor: "var(--color-info-glow)",
        color: "var(--color-info)",
        borderColor: "rgba(6, 182, 212, 0.3)"
      };
    case "Revisión antes de entrega":
      return {
        backgroundColor: "rgba(236, 72, 153, 0.15)",
        color: "#f472b6",
        borderColor: "rgba(236, 72, 153, 0.4)"
      };
    case "Listo para entrega":
      return {
        backgroundColor: "var(--color-success-glow)",
        color: "var(--color-success)",
        borderColor: "rgba(16, 185, 129, 0.3)"
      };
    default:
      return {};
  }
};

const getButtonLabel = (estado) => {
  switch (estado) {
    case "En recepción":
      return "Iniciar Diagnóstico";
    case "En proceso de diagnóstico y presupuesto":
      return "Pedir Autorización";
    case "En espera de autorización":
      return "Iniciar Reparación";
    case "En proceso de reparación":
      return "Control de Calidad";
    case "En período de prueba y control de calidad":
      return "Pasar a Lavado";
    case "En proceso de lavado":
      return "Revisión Antes de Entrega";
    case "Revisión antes de entrega":
      return "Marcar Listo para Entrega";
    case "Listo para entrega":
      return "Facturar y Entregar";
    default:
      return "Siguiente";
  }
};

export default function Taller({ 
  ordenes, 
  setOrdenes, 
  usuarioActual, 
  mecanicos, 
  carwash, 
  setCarwash, 
  lavadores, 
  workshopInventory, 
  setWorkshopInventory, 
  accesoriosInventory = [],
  setAccesoriosInventory,
  comisionMecanico, 
  usuarios = [],
  cuentasPorCobrar,
  setCuentasPorCobrar,
  cuentasPorPagar = [],
  setCuentasPorPagar,
  clientes = [],
  setClientes,
  vehiculos = [],
  setVehiculos,
  carwashPresets = [],
  cotizacionesRepuestos = [],
  setCotizacionesRepuestos,
  softDelete,
  compras = [],
  setCompras,
  tenantId = "lospits",
  addPuntosLealtad,
  workshopBranding = DEFAULT_BRANDING,
  cotizacionesExpress = [],
  setCotizacionesExpress,
  paquetesServicios = [],
  setPaquetesServicios
}) {
  const [showExpressQuoteModal, setShowExpressQuoteModal] = useState(false);
  // 📦 Paquetes de servicio
  const [showPaquetesManager, setShowPaquetesManager] = useState(false);
  const [paqueteDraft, setPaqueteDraft] = useState(null);
  const [paqueteSeleccionadoId, setPaqueteSeleccionadoId] = useState("");
  const [viewingVendorQuotesOrder, setViewingVendorQuotesOrder] = useState(null);
  const [cliente, setCliente] = useState("");
  const [telefono, setTelefono] = useState("");
  const [platePrefix, setPlatePrefix] = useState("P");
  const [plateNumber, setPlateNumber] = useState("");
  const formatVehicleText = (veh) => {
    if (!veh) return "Vehículo no especificado";
    if (typeof veh === "string") return veh;
    if (typeof veh === "object") {
      const parts = [veh.marca, veh.linea, veh.placa ? `(${veh.placa})` : ''].filter(Boolean);
      return parts.join(" ") || veh.placa || "Vehículo sin datos";
    }
    return String(veh);
  };

  const [marca, setMarca] = useState("");
  const [linea, setLinea] = useState("");
  const [anio, setAnio] = useState("");
  const [color, setColor] = useState("");
  const [kilometraje, setKilometraje] = useState("");
  const [chasis, setChasis] = useState("");
  const [combustible, setCombustible] = useState(50);
  const [luces, setLuces] = useState([]);
  const [mecanico, setMecanico] = useState("");
  const [precio, setPrecio] = useState("");
  const [fotos, setFotos] = useState([]);
  const [ingresoExitosoMsg, setIngresoExitosoMsg] = useState(null);
  const isSubmittingFormRef = useRef(false);
  const [formResetKey, setFormResetKey] = useState(0);

  // Client and vehicle suggestions states
  const [activeFieldSuggestions, setActiveFieldSuggestions] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [editingEntryOrder, setEditingEntryOrder] = useState(null);

  // Nit and billing name
  const [nit, setNit] = useState("");
  const [nombreFacturacion, setNombreFacturacion] = useState("");
  const [clientVehiclesModalData, setClientVehiclesModalData] = useState({
    isOpen: false,
    clienteNombre: "",
    vehicles: []
  });

  // Comisión del técnico: respeta la configuración del colaborador y la casilla
  // "Comisiona" de cada línea de mano de obra (ver utils/workshopCalc.js)
  const calculateOrderCommission = (orderObj) => calcOrderCommission(orderObj, usuarios, comisionMecanico);

  // 🛡️ GARANTÍA: penalización al técnico que trabajó previamente el vehículo
  const EMPTY_GARANTIA = { activa: false, tecnico: "", tipo: "porcentaje", valor: "", base: "", ordenOrigenId: null };
  const [garantiaForm, setGarantiaForm] = useState(EMPTY_GARANTIA);

  // Sugerencias a partir de la última orden entregada del mismo vehículo
  const buildGarantiaSuggestion = (placa, excludeId = null) => {
    const prev = findPreviousOrderForPlate(ordenes, placa, excludeId);
    if (!prev) return { tecnico: "", base: "", ordenOrigenId: null, prev: null };
    const stored = parseFloat(prev.comision) || 0;
    const base = stored > 0 ? stored : calcOrderCommission(prev, usuarios, comisionMecanico);
    return { tecnico: prev.mecanico || "", base: base ? String(Math.round(base * 100) / 100) : "", ordenOrigenId: prev.id || null, prev };
  };

  // Convierte el formulario en el objeto que se guarda en la orden
  const buildGarantiaObject = (g) => {
    if (!g || !g.activa) return null;
    const obj = {
      activa: true,
      tecnico: g.tecnico || "",
      tipo: g.tipo === "monto" ? "monto" : "porcentaje",
      valor: parseFloat(g.valor) || 0,
      base: parseFloat(g.base) || 0,
      ordenOrigenId: g.ordenOrigenId || null,
      penalizacionAplicada: !!g.penalizacionAplicada,
      fechaPenalizacion: g.fechaPenalizacion || null
    };
    obj.monto = getWarrantyPenalty(obj);
    return obj;
  };

  const renderGarantiaFields = (g, setG, placa, excludeId = null) => {
    const sug = g.activa ? buildGarantiaSuggestion(placa, excludeId) : null;
    const preview = getWarrantyPenalty({ garantia: { ...g, activa: g.activa } });
    const boxStyle = {
      marginTop: "10px",
      marginBottom: "15px",
      padding: "12px 14px",
      borderRadius: "12px",
      border: `1px solid ${g.activa ? "rgba(245,158,11,0.5)" : "rgba(255,255,255,0.08)"}`,
      background: g.activa ? "linear-gradient(135deg, rgba(245,158,11,0.12), rgba(239,68,68,0.06))" : "rgba(255,255,255,0.02)",
      transition: "all 0.25s ease"
    };
    return (
      <div style={boxStyle}>
        <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontWeight: 700, fontSize: "0.9rem", color: g.activa ? "#fbbf24" : "var(--text-main, #fff)" }}>
          <input
            type="checkbox"
            checked={!!g.activa}
            onChange={(e) => {
              if (e.target.checked) {
                const s = buildGarantiaSuggestion(placa, excludeId);
                setG({ ...g, activa: true, tecnico: g.tecnico || s.tecnico, base: g.base || s.base, ordenOrigenId: g.ordenOrigenId || s.ordenOrigenId });
              } else {
                setG({ ...g, activa: false });
              }
            }}
            style={{ width: "18px", height: "18px", accentColor: "#f59e0b", cursor: "pointer" }}
          />
          🛡️ ¿Es garantía?
        </label>
        {g.activa && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" }}>
            {sug && sug.prev ? (
              <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                Último trabajo entregado de este vehículo: Orden #{String(sug.prev.id).slice(-6)} ({new Date(sug.prev.fecha).toLocaleDateString("es-GT")}) — técnico <strong>{sug.prev.mecanico || "sin asignar"}</strong>
              </span>
            ) : (
              <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                No se encontró un trabajo anterior entregado para esta placa. Selecciona el técnico manualmente.
              </span>
            )}
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: "160px" }}>
                <label style={{ ...styles.label, fontSize: "0.78rem" }}>Técnico penalizado</label>
                <select className="select-field" value={g.tecnico} onChange={(e) => setG({ ...g, tecnico: e.target.value })} style={{ ...styles.select, width: "100%" }}>
                  <option value="">-- Seleccionar --</option>
                  {[...new Set([...(mecanicos || []), g.tecnico].filter(Boolean))].map((m, i) => (
                    <option key={i} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1, minWidth: "140px" }}>
                <label style={{ ...styles.label, fontSize: "0.78rem" }}>Tipo de penalización</label>
                <select className="select-field" value={g.tipo} onChange={(e) => setG({ ...g, tipo: e.target.value })} style={{ ...styles.select, width: "100%" }}>
                  <option value="porcentaje">% de mano de obra pagada</option>
                  <option value="monto">Monto fijo (Q)</option>
                </select>
              </div>
            </div>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: "120px" }}>
                <label style={{ ...styles.label, fontSize: "0.78rem" }}>{g.tipo === "monto" ? "Monto (Q)" : "Porcentaje (%)"}</label>
                <input type="number" min="0" className="input-field" value={g.valor} onChange={(e) => setG({ ...g, valor: e.target.value })} placeholder={g.tipo === "monto" ? "Ej. 150" : "Ej. 50"} />
              </div>
              {g.tipo === "porcentaje" && (
                <div style={{ flex: 1, minWidth: "160px" }}>
                  <label style={{ ...styles.label, fontSize: "0.78rem" }}>Mano de obra pagada al técnico (Q)</label>
                  <input type="number" min="0" className="input-field" value={g.base} onChange={(e) => setG({ ...g, base: e.target.value })} placeholder="Comisión pagada en el trabajo anterior" />
                </div>
              )}
            </div>
            <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#f87171" }}>
              Penalización a descontar en planilla: Q{formatNumero(preview)}
            </div>
          </div>
        )}
      </div>
    );
  };

  const aceptarCotizacionVendedor = (orderId, cotizacion) => {
    if (!cotizacion || !cotizacion.ofertas) return;

    const currentOrder = (ordenes || []).find(o => String(o.id) === String(orderId));
    if (!currentOrder) return;

    const budget = currentOrder.presupuesto || { labor: [], parts: [], services: [], discount: 0 };
    const currentParts = budget.parts || [];

    // Update budget parts with vendor prices and specs
    const updatedParts = currentParts.map((p, idx) => {
      const matchingOferta = cotizacion.ofertas.find(o => o.repuestoId === `p_${idx}` || o.repuestoDesc?.toLowerCase() === p.desc?.toLowerCase());
      if (matchingOferta && matchingOferta.disponible) {
        const vendorPrice = parseFloat(matchingOferta.precio) || 0;
        const currentSalePrice = parseFloat(p.salePrice || p.price) || 0;
        const newSalePrice = currentSalePrice > vendorPrice ? currentSalePrice : (vendorPrice * 1.35);

        return {
          ...p,
          brand: matchingOferta.marcaRepuesto || p.brand || cotizacion.vendedorNombre || "Proveedor",
          purchasePrice: vendorPrice,
          unitCost: vendorPrice,
          salePrice: newSalePrice,
          price: newSalePrice
        };
      }
      return p;
    });

    const updatedBudget = {
      ...budget,
      parts: updatedParts
    };

    // Recalculate order total
    const totalLabor = (updatedBudget.labor || []).reduce((sum, i) => sum + (parseFloat(i.price) || 0), 0);
    const totalParts = updatedParts.reduce((sum, i) => sum + ((parseFloat(i.qty) || 1) * (parseFloat(i.salePrice || i.price) || 0)), 0);
    const totalServices = (updatedBudget.services || []).reduce((sum, i) => sum + (parseFloat(i.price) || 0), 0);
    const subTotal = totalLabor + totalParts + totalServices;
    const discountPct = parseFloat(updatedBudget.discount) || 0;
    const granTotal = subTotal - (subTotal * (discountPct / 100));

    const updatedOrder = {
      ...currentOrder,
      presupuesto: updatedBudget,
      total: granTotal,
      updatedAt: new Date().toISOString()
    };

    setOrdenes(prev => (prev || []).map(o => String(o.id) === String(orderId) ? updatedOrder : o));
    setViewingVendorQuotesOrder(null);
    alert(`¡Cotización de ${cotizacion.vendedorNombre} aceptada con éxito e integrada al presupuesto del taller!`);
  };

  // Multiple motives
  const [motivosIngreso, setMotivosIngreso] = useState([]);
  const [inputMotivo, setInputMotivo] = useState("");

  // Checklist
  const [checklist, setChecklist] = useState(() => {
    const initial = {};
    defaultChecklistItems.forEach(item => {
      initial[item.id] = { status: "Bueno", note: "" };
    });
    return initial;
  });

  // Dynamic warning lights state
  const [warningLightsList, setWarningLightsList] = useState(() => {
    return getLocalStorage("warningLightsList", warningLightsDef);
  });
  useEffect(() => {
    setLocalStorage("warningLightsList", warningLightsList);
  }, [warningLightsList]);

  // Checkout modal states
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  // Respuesta del cliente al presupuesto: { orden, modo: "total" | "parcial" }
  const [autorizacionModal, setAutorizacionModal] = useState(null);
  const [checkoutNit, setCheckoutNit] = useState("");
  const [checkoutNombreFacturacion, setCheckoutNombreFacturacion] = useState("");
  const [checkoutPayments, setCheckoutPayments] = useState({
    efectivo: "",
    transferencia: "",
    cheque: "",
    tarjeta: "",
    credito: ""
  });
  const [selectedPaymentMethods, setSelectedPaymentMethods] = useState([]);

  // ==========================================
  // 💵 ANTICIPOS & RECIBOS DE CAJA STATES & LOGIC
  // ==========================================
  const [anticipoModalOrder, setAnticipoModalOrder] = useState(null);
  const [anticipoMonto, setAnticipoMonto] = useState("");
  const [anticipoMetodo, setAnticipoMetodo] = useState("Efectivo");
  const [anticipoReferencia, setAnticipoReferencia] = useState("");
  const [anticipoNotas, setAnticipoNotas] = useState("");
  const [anticipoFecha, setAnticipoFecha] = useState("");

  const getOrderAnticiposList = (o) => {
    if (!o) return [];
    if (Array.isArray(o.anticipos) && o.anticipos.length > 0) return o.anticipos;
    if (parseFloat(o.anticipo) > 0) {
      return [{
        id: "ANT-INICIAL",
        monto: parseFloat(o.anticipo),
        metodoPago: o.metodoPago || "Efectivo",
        referencia: "Anticipo de apertura",
        notas: "Registrado al crear orden / cotización",
        fecha: o.fecha || new Date().toISOString(),
        registradoPor: o.creadoPor || "Admin"
      }];
    }
    return [];
  };

  const getOrderTotalAnticipos = (o) => {
    if (!o) return 0;
    const list = getOrderAnticiposList(o);
    if (list.length > 0) {
      return list.reduce((sum, a) => sum + (parseFloat(a.monto) || 0), 0);
    }
    return parseFloat(o.anticipo) || 0;
  };

  const abrirAnticiposModal = (orden) => {
    setAnticipoModalOrder(orden);
    setAnticipoMonto("");
    setAnticipoMetodo("Efectivo");
    setAnticipoReferencia("");
    setAnticipoNotas("");
    const nowLocal = new Date();
    nowLocal.setMinutes(nowLocal.getMinutes() - nowLocal.getTimezoneOffset());
    setAnticipoFecha(nowLocal.toISOString().slice(0, 16));
  };

  const handleRegistrarAnticipo = (shouldPrint = false) => {
    if (!anticipoModalOrder) return;
    const montoNum = parseFloat(anticipoMonto);
    if (isNaN(montoNum) || montoNum <= 0) {
      alert("Por favor ingresa un monto válido mayor a 0 para el anticipo.");
      return;
    }

    const currentList = getOrderAnticiposList(anticipoModalOrder);
    const newAnticipo = {
      id: "ANT-" + Date.now(),
      monto: montoNum,
      metodoPago: anticipoMetodo,
      referencia: anticipoReferencia.trim(),
      notas: anticipoNotas.trim(),
      fecha: anticipoFecha ? new Date(anticipoFecha).toISOString() : new Date().toISOString(),
      registradoPor: usuarioActual?.nombre || usuarioActual?.user || usuarioActual?.name || "Admin"
    };

    const updatedAnticipos = [...currentList, newAnticipo];
    const totalAnticipos = updatedAnticipos.reduce((sum, a) => sum + (parseFloat(a.monto) || 0), 0);

    const updatedOrder = {
      ...anticipoModalOrder,
      anticipos: updatedAnticipos,
      anticipo: totalAnticipos,
      updatedAt: new Date().toISOString()
    };

    setOrdenes(prev => (prev || []).map(o => String(o.id) === String(updatedOrder.id) ? updatedOrder : o));
    setAnticipoModalOrder(updatedOrder);

    setAnticipoMonto("");
    setAnticipoReferencia("");
    setAnticipoNotas("");

    if (shouldPrint) {
      imprimirReciboAnticipo(updatedOrder, newAnticipo);
    } else {
      alert(`✅ Anticipo por ${formatMoney(montoNum)} registrado con éxito.`);
    }
  };

  const handleEliminarAnticipo = (anticipoId) => {
    if (!isManager) {
      alert("Solo el personal administrativo o cajero puede anular un anticipo.");
      return;
    }
    if (!window.confirm("¿Seguro que deseas eliminar este anticipo? Esta acción revertirá el saldo de la orden.")) return;
    
    const currentList = getOrderAnticiposList(anticipoModalOrder);
    const updatedAnticipos = currentList.filter(a => String(a.id) !== String(anticipoId));
    const totalAnticipos = updatedAnticipos.reduce((sum, a) => sum + (parseFloat(a.monto) || 0), 0);

    const updatedOrder = {
      ...anticipoModalOrder,
      anticipos: updatedAnticipos,
      anticipo: totalAnticipos,
      updatedAt: new Date().toISOString()
    };

    setOrdenes(prev => (prev || []).map(o => String(o.id) === String(updatedOrder.id) ? updatedOrder : o));
    setAnticipoModalOrder(updatedOrder);
  };

  const imprimirReciboAnticipo = (order, anticipo) => {
    if (!order || !anticipo) return;
    const printWin = window.open("", "_blank");
    if (!printWin) {
      alert("Por favor permite las ventanas emergentes (popups) para imprimir el recibo de caja.");
      return;
    }

    const totalAnticipos = getOrderTotalAnticipos(order);
    const totalOrden = parseFloat(order.total) || 0;
    const saldoRestante = totalOrden > 0 ? Math.max(0, totalOrden - totalAnticipos) : 0;
    const fechaObj = anticipo.fecha ? new Date(anticipo.fecha) : new Date();
    const fechaFmt = fechaObj.toLocaleDateString("es-GT", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
    const receiptCorrelative = String(anticipo.id || "").replace("ANT-", "");

    printWin.document.write(themeHtmlDocument(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Recibo de Caja - Anticipo #${receiptCorrelative} - ${order.cliente}</title>
          <style>
            @page { size: auto; margin: 12mm; }
            * { box-sizing: border-box; }
            body {
              font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
              color: #1f2937;
              margin: 0;
              padding: 15px;
              background: #fff;
              line-height: 1.4;
            }
            .receipt-box {
              max-width: 680px;
              margin: 0 auto;
              border: 2px solid #1e3a8a;
              border-radius: 12px;
              padding: 22px;
              position: relative;
            }
            .header-flex {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              border-bottom: 2px solid #2563eb;
              padding-bottom: 12px;
              margin-bottom: 14px;
            }
            .company-name {
              font-size: 22px;
              font-weight: 900;
              color: #1e3a8a;
              margin: 0;
              letter-spacing: -0.5px;
            }
            .company-sub {
              font-size: 11px;
              font-weight: 700;
              color: #4b5563;
              text-transform: uppercase;
              margin: 3px 0 0 0;
            }
            .badge-correlativo {
              background: #eff6ff;
              border: 1px solid #bfdbfe;
              border-radius: 8px;
              padding: 6px 12px;
              text-align: right;
            }
            .badge-title {
              font-size: 11px;
              font-weight: 800;
              color: #1e40af;
              text-transform: uppercase;
              margin: 0;
            }
            .badge-num {
              font-size: 16px;
              font-weight: 900;
              color: #0f172a;
              margin: 2px 0 0 0;
            }
            .grid-2 {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 12px;
              margin-bottom: 14px;
            }
            .card-section {
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 8px;
              padding: 10px 12px;
            }
            .sec-title {
              font-size: 11px;
              font-weight: 800;
              text-transform: uppercase;
              color: #1e3a8a;
              margin: 0 0 6px 0;
              border-bottom: 1px solid #e2e8f0;
              padding-bottom: 4px;
            }
            .row-data {
              display: flex;
              justify-content: space-between;
              font-size: 12px;
              margin-bottom: 4px;
            }
            .lbl {
              color: #64748b;
              font-weight: 600;
            }
            .val {
              color: #0f172a;
              font-weight: 700;
              text-align: right;
            }
            .banner-monto {
              background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%);
              color: #fff;
              border-radius: 10px;
              padding: 14px 18px;
              margin: 14px 0;
              display: flex;
              justify-content: space-between;
              align-items: center;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .banner-lbl {
              font-size: 13px;
              text-transform: uppercase;
              font-weight: 700;
              letter-spacing: 0.5px;
            }
            .banner-val {
              font-size: 24px;
              font-weight: 900;
            }
            .table-balance {
              width: 100%;
              border-collapse: collapse;
              margin-top: 10px;
              font-size: 12px;
            }
            .table-balance th, .table-balance td {
              border: 1px solid #cbd5e1;
              padding: 6px 10px;
            }
            .table-balance th {
              background: #f1f5f9;
              color: #334155;
              text-align: left;
            }
            .table-balance td.num {
              text-align: right;
              font-weight: 800;
            }
            .signatures {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 40px;
              margin-top: 45px;
              text-align: center;
            }
            .sig-line {
              border-top: 1px solid #475569;
              padding-top: 6px;
              font-size: 11px;
              color: #334155;
              font-weight: 700;
              text-transform: uppercase;
            }
            .footer-notes {
              margin-top: 18px;
              padding-top: 8px;
              border-top: 1px dashed #cbd5e1;
              font-size: 10px;
              color: #64748b;
              text-align: center;
            }
            @media print {
              body { padding: 0; }
              .receipt-box { border: 1.5px solid #000; }
            }
          </style>
        </head>
        <body>
          <div class="receipt-box">
            <div class="header-flex">
              <div>
                <h1 class="company-name">🏁 LOS PITS AUTO CENTER</h1>
                <p class="company-sub">Taller Mecánico Especializado & Carwash</p>
                <p style="font-size: 11px; color: #64748b; margin: 2px 0 0 0;">Comprobante Oficial de Caja - Anticipo a Cuenta</p>
              </div>
              <div class="badge-correlativo">
                <p class="badge-title">Recibo de Caja</p>
                <p class="badge-num">#REC-${receiptCorrelative.slice(-6) || "0001"}</p>
                <small style="color: #64748b; font-size: 10px;">Orden #${order.id}</small>
              </div>
            </div>

            <!-- Datos Cliente & Vehículo -->
            <div class="grid-2">
              <div class="card-section">
                <div class="sec-title">👤 Datos del Cliente</div>
                <div class="row-data"><span class="lbl">Cliente:</span><span class="val">${order.cliente}</span></div>
                <div class="row-data"><span class="lbl">Teléfono:</span><span class="val">${order.telefono || "N/A"}</span></div>
                <div class="row-data"><span class="lbl">NIT:</span><span class="val">${order.nit || "C/F"}</span></div>
                <div class="row-data"><span class="lbl">Facturación:</span><span class="val">${order.nombreFacturacion || order.cliente}</span></div>
              </div>

              <div class="card-section">
                <div class="sec-title">🚗 Datos del Vehículo</div>
                <div class="row-data"><span class="lbl">Placa:</span><span class="val" style="color: #1e40af;">${order.placa || "N/A"}</span></div>
                <div class="row-data"><span class="lbl">Vehículo:</span><span class="val">${[order.marca, order.linea].filter(Boolean).join(" ") || formatVehicleText(order.vehiculo)}</span></div>
                <div class="row-data"><span class="lbl">Color / Año:</span><span class="val">${[order.color, order.anio].filter(Boolean).join(" • ") || "N/A"}</span></div>
                <div class="row-data"><span class="lbl">Kilometraje:</span><span class="val">${order.kilometraje ? parseInt(order.kilometraje).toLocaleString() + " Km" : "N/A"}</span></div>
                ${order.chasis ? `<div class="row-data"><span class="lbl">Chasis:</span><span class="val">${order.chasis}</span></div>` : ""}
              </div>
            </div>

            <!-- Banner Monto -->
            <div class="banner-monto">
              <div>
                <div class="banner-lbl">Monto Aportado (Anticipo)</div>
                <div style="font-size: 12px; opacity: 0.9; margin-top: 2px;">Método de Pago: <strong>${(anticipo.metodoPago || "Efectivo").toUpperCase()}</strong></div>
              </div>
              <div class="banner-val">Q${formatNumero(parseFloat(anticipo.monto))}</div>
            </div>

            <!-- Detalle del Anticipo -->
            <div class="card-section" style="margin-bottom: 14px;">
              <div class="sec-title">📋 Información de la Transacción</div>
              <div class="row-data"><span class="lbl">Fecha y Hora de Recepción:</span><span class="val">${fechaFmt}</span></div>
              <div class="row-data"><span class="lbl">No. Referencia / Autorización / Boleta:</span><span class="val">${anticipo.referencia || "No especificada"}</span></div>
              <div class="row-data"><span class="lbl">Concepto / Motivo:</span><span class="val">${anticipo.notas || "Anticipo para repuestos y/o mano de obra de orden de taller"}</span></div>
              <div class="row-data"><span class="lbl">Trabajo / Motivo de Ingreso:</span><span class="val">${order.motivoIngreso || order.trabajo || "Servicio General"}</span></div>
              <div class="row-data"><span class="lbl">Recibido en Caja Por:</span><span class="val">${anticipo.registradoPor || "Caja Los Pits"}</span></div>
            </div>

            <!-- Estado de Cuenta de la Orden -->
            <div class="card-section">
              <div class="sec-title">💰 Estado de Cuenta de la Orden de Taller</div>
              <table class="table-balance">
                <thead>
                  <tr>
                    <th>Concepto Contable</th>
                    <th style="text-align: right;">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Total Trabajo Presupuestado</td>
                    <td class="num">${totalOrden > 0 ? "Q" + formatNumero(totalOrden) : "Pendiente de Presupuesto"}</td>
                  </tr>
                  <tr>
                    <td>Total Anticipos Acumulados a la Fecha</td>
                    <td class="num" style="color: #16a34a;">- Q${formatNumero(totalAnticipos)}</td>
                  </tr>
                  <tr style="background: #f8fafc; font-weight: 800;">
                    <td>Saldo Pendiente por Liquidar</td>
                    <td class="num" style="color: ${saldoRestante > 0 ? '#dc2626' : '#16a34a'}; font-size: 13px;">
                      ${totalOrden > 0 ? "Q" + formatNumero(saldoRestante) : "Se calculará al autorizar presupuesto"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Firmas -->
            <div class="signatures">
              <div>
                <div class="sig-line">Firma del Cliente<br/><small style="font-weight: normal; color: #64748b;">${order.cliente}</small></div>
              </div>
              <div>
                <div class="sig-line">Recibido en Caja (Sello y Firma)<br/><small style="font-weight: normal; color: #64748b;">${anticipo.registradoPor || "Caja Los Pits"}</small></div>
              </div>
            </div>

            <div class="footer-notes">
              Este comprobante ampara legalmente el anticipo indicado. El valor aportado será deducido íntegramente de la liquidación final al momento de la entrega del vehículo. Conserve este comprobante.
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `, workshopBranding));
    printWin.document.close();
  };

  // ==========================================
  // 📊 COSTOS, GANANCIAS Y ESTADO DE RESULTADOS (P&L)
  // ==========================================
  const [costosModalOrder, setCostosModalOrder] = useState(null);
  const [costosBudgetDraft, setCostosBudgetDraft] = useState(null);
  const [costosSavedAlert, setCostosSavedAlert] = useState(false);

  const getOrderFinancialBreakdown = (order, customBudget = null) => {
    if (!order) return {
      items: [],
      ventasLabor: 0,
      costoLabor: 0,
      utilidadLabor: 0,
      ventasParts: 0,
      costoParts: 0,
      utilidadParts: 0,
      ventasInsumos: 0,
      costoInsumos: 0,
      utilidadInsumos: 0,
      ventasServices: 0,
      costoServices: 0,
      utilidadServices: 0,
      ventasTools: 0,
      costoTools: 0,
      utilidadTools: 0,
      subtotalVentas: 0,
      descuento: 0,
      ventasNetas: 0,
      costosTotales: 0,
      utilidadBruta: 0,
      margenBrutoPct: 0
    };

    const b = customBudget || order.presupuesto || { labor: [], parts: [], insumos: [], tools: [], services: [], discount: 0 };
    const items = [];

    // 1. Labor
    let ventasLabor = 0;
    let costoLabor = 0;
    const mechName = order.mecanico;
    const mechUser = (usuarios || []).find(u => u && String(u.user || "").toLowerCase().trim() === String(mechName || "").toLowerCase().trim());
    const pctLabor = mechUser ? (mechUser.comisionTaller !== undefined ? Number(mechUser.comisionTaller) / 100 : comisionMecanico) : comisionMecanico;

    (b.labor || []).forEach((item, idx) => {
      const vUnit = parseFloat(item.price) || 0;
      const cUnit = item.cost !== undefined && item.cost !== "" ? (parseFloat(item.cost) || 0) : (laborComisiona(item) ? vUnit * pctLabor : 0);
      const profit = vUnit - cUnit;
      const margin = vUnit > 0 ? (profit / vUnit) * 100 : 0;
      ventasLabor += vUnit;
      costoLabor += cUnit;
      items.push({
        id: `labor_${idx}`,
        category: "labor",
        categoryLabel: "🛠️ Mano de Obra",
        desc: item.desc || "Mano de obra",
        qty: 1,
        costUnit: cUnit,
        costTotal: cUnit,
        saleUnit: vUnit,
        saleTotal: vUnit,
        profit,
        margin,
        typeKey: "labor",
        typeIndex: idx,
        isCustomCost: item.cost !== undefined
      });
    });

    if ((b.labor || []).length === 0 && order.total > 0 && (!b.parts || b.parts.length === 0)) {
      const vUnit = parseFloat(order.total) || 0;
      const cUnit = parseFloat(order.comision) || (vUnit * pctLabor);
      const profit = vUnit - cUnit;
      const margin = vUnit > 0 ? (profit / vUnit) * 100 : 0;
      ventasLabor += vUnit;
      costoLabor += cUnit;
      items.push({
        id: "labor_generic",
        category: "labor",
        categoryLabel: "🛠️ Mano de Obra",
        desc: order.motivoIngreso || order.trabajo || "Trabajo de Reparación General",
        qty: 1,
        costUnit: cUnit,
        costTotal: cUnit,
        saleUnit: vUnit,
        saleTotal: vUnit,
        profit,
        margin,
        typeKey: "labor_generic",
        typeIndex: -1,
        isCustomCost: false
      });
    }

    // 2. Parts
    let ventasParts = 0;
    let costoParts = 0;
    (b.parts || []).forEach((part, idx) => {
      const qty = parseFloat(part.qty) || 1;
      const cUnit = parseFloat(part.purchasePrice ?? part.unitCost ?? part.cost ?? 0) || 0;
      const vUnit = parseFloat(part.salePrice ?? part.price ?? 0) || 0;
      const cTot = qty * cUnit;
      const vTot = qty * vUnit;
      const profit = vTot - cTot;
      const margin = vTot > 0 ? (profit / vTot) * 100 : 0;
      ventasParts += vTot;
      costoParts += cTot;
      items.push({
        id: `part_${idx}`,
        category: "part",
        categoryLabel: "📦 Repuesto",
        desc: `${part.desc || "Repuesto"} ${part.brand ? `(${part.brand})` : ""}${part.code ? ` [${part.code}]` : ""}`.trim(),
        qty,
        costUnit: cUnit,
        costTotal: cTot,
        saleUnit: vUnit,
        saleTotal: vTot,
        profit,
        margin,
        typeKey: "parts",
        typeIndex: idx
      });
    });

    // 3. Insumos
    let ventasInsumos = 0;
    let costoInsumos = 0;
    (b.insumos || []).forEach((insumo, idx) => {
      const qty = parseFloat(insumo.qty) || 1;
      const cUnit = parseFloat(insumo.purchasePrice ?? insumo.cost ?? 0) || 0;
      const vUnit = parseFloat(insumo.salePrice ?? insumo.price ?? 0) || 0;
      const cTot = qty * cUnit;
      const vTot = qty * vUnit;
      const profit = vTot - cTot;
      const margin = vTot > 0 ? (profit / vTot) * 100 : 0;
      ventasInsumos += vTot;
      costoInsumos += cTot;
      items.push({
        id: `insumo_${idx}`,
        category: "insumo",
        categoryLabel: "🧪 Insumo",
        desc: insumo.desc || "Insumo de taller",
        qty,
        costUnit: cUnit,
        costTotal: cTot,
        saleUnit: vUnit,
        saleTotal: vTot,
        profit,
        margin,
        typeKey: "insumos",
        typeIndex: idx
      });
    });

    // 4. Tools
    let ventasTools = 0;
    let costoTools = 0;
    (b.tools || []).forEach((tool, idx) => {
      const qty = parseFloat(tool.qty) || 1;
      const cUnit = parseFloat(tool.price ?? tool.purchasePrice ?? 0) || 0;
      const vUnit = parseFloat(tool.salePrice ?? tool.price ?? 0) || 0;
      const cTot = qty * cUnit;
      const vTot = qty * vUnit;
      const profit = vTot - cTot;
      const margin = vTot > 0 ? (profit / vTot) * 100 : 0;
      ventasTools += vTot;
      costoTools += cTot;
      items.push({
        id: `tool_${idx}`,
        category: "tool",
        categoryLabel: "🧰 Herramienta Especial",
        desc: tool.desc || "Uso de herramienta / torno",
        qty,
        costUnit: cUnit,
        costTotal: cTot,
        saleUnit: vUnit,
        saleTotal: vTot,
        profit,
        margin,
        typeKey: "tools",
        typeIndex: idx
      });
    });

    // 5. External Services
    let ventasServices = 0;
    let costoServices = 0;
    (b.services || []).forEach((service, idx) => {
      const cUnit = parseFloat(service.purchasePrice ?? service.cost ?? 0) || 0;
      const vUnit = parseFloat(service.price ?? service.salePrice ?? 0) || 0;
      const profit = vUnit - cUnit;
      const margin = vUnit > 0 ? (profit / vUnit) * 100 : 0;
      ventasServices += vUnit;
      costoServices += cUnit;
      items.push({
        id: `service_${idx}`,
        category: "service",
        categoryLabel: "💼 Servicio Externo",
        desc: service.desc || "Servicio tercerizado",
        qty: 1,
        costUnit: cUnit,
        costTotal: cUnit,
        saleUnit: vUnit,
        saleTotal: vUnit,
        profit,
        margin,
        typeKey: "services",
        typeIndex: idx
      });
    });

    const subtotalVentas = ventasLabor + ventasParts + ventasInsumos + ventasTools + ventasServices;
    let descuento = 0;
    if (b.discountType === "fixed" && b.discountFixed !== undefined) {
      descuento = Math.min(subtotalVentas, parseFloat(b.discountFixed) || 0);
    } else {
      const discountPct = parseFloat(b.discount) || 0;
      descuento = subtotalVentas * (discountPct / 100);
    }

    const ventasNetas = Math.max(0, subtotalVentas - descuento);
    const costosTotales = costoLabor + costoParts + costoInsumos + costoTools + costoServices;
    const utilidadBruta = ventasNetas - costosTotales;
    const margenBrutoPct = ventasNetas > 0 ? (utilidadBruta / ventasNetas) * 100 : 0;

    return {
      items,
      ventasLabor,
      costoLabor,
      utilidadLabor: ventasLabor - costoLabor,
      ventasParts,
      costoParts,
      utilidadParts: ventasParts - costoParts,
      ventasInsumos,
      costoInsumos,
      utilidadInsumos: ventasInsumos - costoInsumos,
      ventasServices,
      costoServices,
      utilidadServices: ventasServices - costoServices,
      ventasTools,
      costoTools,
      utilidadTools: ventasTools - costoTools,
      subtotalVentas,
      descuento,
      ventasNetas,
      costosTotales,
      utilidadBruta,
      margenBrutoPct
    };
  };

  const abrirCostosGananciasModal = (orden) => {
    setCostosModalOrder(orden);
    const clone = JSON.parse(JSON.stringify(orden.presupuesto || { labor: [], parts: [], insumos: [], tools: [], services: [], discount: 0 }));
    setCostosBudgetDraft(clone);
    setCostosSavedAlert(false);
  };

  const guardarAjustesCostos = () => {
    if (!costosModalOrder || !costosBudgetDraft) return;

    const breakdown = getOrderFinancialBreakdown(costosModalOrder, costosBudgetDraft);
    const granTotal = breakdown.ventasNetas;

    const updatedOrder = {
      ...costosModalOrder,
      presupuesto: costosBudgetDraft,
      total: granTotal > 0 ? granTotal : costosModalOrder.total,
      comision: calculateOrderCommission({ ...costosModalOrder, presupuesto: costosBudgetDraft, total: granTotal }),
      updatedAt: new Date().toISOString()
    };

    setOrdenes(prev => (prev || []).map(o => String(o.id) === String(updatedOrder.id) ? updatedOrder : o));
    setCostosModalOrder(updatedOrder);
    setCostosSavedAlert(true);
    setTimeout(() => setCostosSavedAlert(false), 3000);
  };

  const imprimirEstadoResultadosOrden = (order) => {
    if (!order) return;
    const printWin = window.open("", "_blank");
    if (!printWin) {
      alert("Por favor permite las ventanas emergentes (popups) para imprimir el Estado de Resultados.");
      return;
    }

    const b = costosBudgetDraft || order.presupuesto;
    const fin = getOrderFinancialBreakdown(order, b);
    const totalAnticipos = getOrderTotalAnticipos(order);
    const saldoRestante = fin.ventasNetas > 0 ? Math.max(0, fin.ventasNetas - totalAnticipos) : 0;
    const fechaEmision = new Date().toLocaleDateString("es-GT", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });

    printWin.document.write(themeHtmlDocument(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Estado de Resultados - Orden #${order.id} - ${order.cliente}</title>
          <style>
            @page { size: auto; margin: 12mm; }
            * { box-sizing: border-box; }
            body {
              font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
              color: #1f2937;
              margin: 0;
              padding: 15px;
              background: #fff;
              line-height: 1.4;
            }
            .pnl-container {
              max-width: 800px;
              margin: 0 auto;
              border: 2px solid #1e3a8a;
              border-radius: 12px;
              padding: 22px;
            }
            .header-flex {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              border-bottom: 2px solid #3b82f6;
              padding-bottom: 12px;
              margin-bottom: 16px;
            }
            .brand-name {
              font-size: 22px;
              font-weight: 900;
              color: #1e3a8a;
              margin: 0;
            }
            .brand-sub {
              font-size: 11px;
              font-weight: 700;
              color: #4b5563;
              text-transform: uppercase;
              margin: 2px 0 0 0;
            }
            .badge-pnl {
              background: #f0fdf4;
              border: 1px solid #86efac;
              border-radius: 8px;
              padding: 6px 14px;
              text-align: right;
            }
            .kpi-grid {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 10px;
              margin-bottom: 16px;
            }
            .kpi-card {
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 8px;
              padding: 10px;
              text-align: center;
            }
            .kpi-lbl {
              font-size: 10px;
              font-weight: 800;
              color: #64748b;
              text-transform: uppercase;
            }
            .kpi-val {
              font-size: 16px;
              font-weight: 900;
              margin-top: 3px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              font-size: 11px;
              margin-bottom: 16px;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 6px 8px;
            }
            th {
              background: #f1f5f9;
              font-weight: 700;
              color: #334155;
            }
            td.num {
              text-align: right;
              font-weight: 600;
            }
            .sec-header {
              background: #1e3a8a;
              color: #fff;
              font-weight: 800;
              padding: 6px 10px;
              font-size: 11px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .statement-box {
              background: #f8fafc;
              border: 1.5px solid #cbd5e1;
              border-radius: 8px;
              padding: 14px;
              margin-top: 14px;
            }
            .statement-row {
              display: flex;
              justify-content: space-between;
              padding: 4px 0;
              font-size: 12px;
            }
            .statement-total {
              font-size: 14px;
              font-weight: 900;
              border-top: 2px solid #1e3a8a;
              border-bottom: 2px solid #1e3a8a;
              padding: 6px 0;
              margin: 6px 0;
            }
            .signatures {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 40px;
              margin-top: 40px;
              text-align: center;
            }
            .sig-line {
              border-top: 1px solid #475569;
              padding-top: 6px;
              font-size: 11px;
              color: #334155;
              font-weight: 700;
              text-transform: uppercase;
            }
            @media print {
              body { padding: 0; }
              .pnl-container { border: 1px solid #000; }
            }
          </style>
        </head>
        <body>
          <div class="pnl-container">
            <div class="header-flex">
              <div>
                <h1 class="brand-name">🏁 LOS PITS AUTO CENTER</h1>
                <p class="brand-sub">Estado de Resultados y Rentabilidad por Orden</p>
                <p style="font-size: 11px; color: #64748b; margin: 4px 0 0 0;">
                  Orden #${order.id} • Cliente: <strong>${order.cliente}</strong> • Vehículo: <strong>${formatVehicleText(order.vehiculo)}</strong> (${order.placa || "Sin placa"})
                </p>
                <p style="font-size: 10px; color: #64748b; margin: 2px 0 0 0;">
                  Mecánico: ${order.mecanico || "Sin asignar"} • Estado: ${order.estado} • Fecha: ${fechaEmision}
                </p>
              </div>
              <div class="badge-pnl">
                <div style="font-size: 10px; font-weight: 800; color: #16a34a; text-transform: uppercase;">Margen Operativo</div>
                <div style="font-size: 20px; font-weight: 900; color: ${fin.utilidadBruta >= 0 ? '#16a34a' : '#dc2626'};">
                  ${fin.margenBrutoPct.toFixed(1)}%
                </div>
                <small style="color: #64748b; font-size: 10px;">${fin.utilidadBruta >= 0 ? '🟢 Rentable' : '🔴 Déficit'}</small>
              </div>
            </div>

            <!-- KPI Cards -->
            <div class="kpi-grid">
              <div class="kpi-card">
                <div class="kpi-lbl">Ventas Totales Netas</div>
                <div class="kpi-val" style="color: #1e40af;">Q${formatNumero(fin.ventasNetas)}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">Costos Directos Totales</div>
                <div class="kpi-val" style="color: #b91c1c;">Q${formatNumero(fin.costosTotales)}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">Utilidad Bruta (Ganancia)</div>
                <div class="kpi-val" style="color: ${fin.utilidadBruta >= 0 ? '#16a34a' : '#dc2626'};">
                  Q${formatNumero(fin.utilidadBruta)}
                </div>
              </div>
              <div class="kpi-card">
                <div class="kpi-lbl">Anticipos Recibidos</div>
                <div class="kpi-val" style="color: #0f172a;">Q${formatNumero(totalAnticipos)}</div>
              </div>
            </div>

            <!-- Desglose de Items -->
            <div class="sec-header">📋 Desglose Detallado de Items (Costos vs. Precios de Venta)</div>
            <table>
              <thead>
                <tr>
                  <th style="width: 15%;">Tipo</th>
                  <th style="width: 35%;">Descripción del Item</th>
                  <th style="text-align: center; width: 6%;">Cant.</th>
                  <th style="text-align: right; width: 11%;">Costo Unit.</th>
                  <th style="text-align: right; width: 11%;">Total Costo</th>
                  <th style="text-align: right; width: 11%;">Venta Unit.</th>
                  <th style="text-align: right; width: 11%;">Total Venta</th>
                  <th style="text-align: right; width: 12%;">Ganancia</th>
                  <th style="text-align: right; width: 8%;">Margen</th>
                </tr>
              </thead>
              <tbody>
                ${fin.items.map(item => `
                  <tr>
                    <td>${item.categoryLabel}</td>
                    <td><strong>${item.desc}</strong></td>
                    <td style="text-align: center;">${item.qty}</td>
                    <td class="num">Q${formatNumero(item.costUnit)}</td>
                    <td class="num" style="color: #b91c1c;">Q${formatNumero(item.costTotal)}</td>
                    <td class="num">Q${formatNumero(item.saleUnit)}</td>
                    <td class="num" style="color: #1e40af;">Q${formatNumero(item.saleTotal)}</td>
                    <td class="num" style="color: ${item.profit >= 0 ? '#16a34a' : '#dc2626'}; font-weight: 800;">Q${formatNumero(item.profit)}</td>
                    <td class="num">${item.margin.toFixed(1)}%</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>

            <!-- Estado de Resultados (P&L Formal) -->
            <div class="statement-box">
              <h3 style="margin: 0 0 10px 0; font-size: 13px; color: #1e3a8a; text-transform: uppercase;">
                📊 Estado de Resultados Específico de la Orden
              </h3>

              <div style="font-weight: 800; color: #1e40af; font-size: 11px; margin-bottom: 4px;">I. INGRESOS POR VENTAS (RECAUDACIÓN)</div>
              <div class="statement-row"><span>• Mano de Obra Facturada:</span><span>Q${formatNumero(fin.ventasLabor)}</span></div>
              <div class="statement-row"><span>• Repuestos y Materiales:</span><span>Q${formatNumero(fin.ventasParts)}</span></div>
              <div class="statement-row"><span>• Insumos de Taller:</span><span>Q${formatNumero(fin.ventasInsumos)}</span></div>
              <div class="statement-row"><span>• Servicios Externos / Terceros:</span><span>Q${formatNumero(fin.ventasServices)}</span></div>
              ${fin.ventasTools > 0 ? `<div class="statement-row"><span>• Herramienta Especial / Torno:</span><span>Q${formatNumero(fin.ventasTools)}</span></div>` : ""}
              <div class="statement-row" style="font-weight: 700; border-top: 1px solid #e2e8f0; padding-top: 4px;">
                <span>Subtotal Ventas Brutas:</span><span>Q${formatNumero(fin.subtotalVentas)}</span>
              </div>
              ${fin.descuento > 0 ? `<div class="statement-row" style="color: #dc2626;"><span>(-) Descuento Otorgado:</span><span>- Q${formatNumero(fin.descuento)}</span></div>` : ""}
              <div class="statement-row" style="font-weight: 800; color: #1e40af; border-top: 1px solid #cbd5e1; padding-top: 4px;">
                <span>(=) TOTAL VENTAS NETAS:</span><span>Q${formatNumero(fin.ventasNetas)}</span>
              </div>

              <div style="font-weight: 800; color: #b91c1c; font-size: 11px; margin: 12px 0 4px 0;">II. COSTOS DIRECTOS DE OPERACIÓN (COGS)</div>
              <div class="statement-row"><span>• Costo de Repuestos Adquiridos:</span><span style="color: #b91c1c;">- Q${formatNumero(fin.costoParts)}</span></div>
              <div class="statement-row"><span>• Costo de Insumos:</span><span style="color: #b91c1c;">- Q${formatNumero(fin.costoInsumos)}</span></div>
              <div class="statement-row"><span>• Costo de Servicios Externos / Terceros:</span><span style="color: #b91c1c;">- Q${formatNumero(fin.costoServices)}</span></div>
              <div class="statement-row"><span>• Costo Mano de Obra (Comisión Técnico / Mecánico):</span><span style="color: #b91c1c;">- Q${formatNumero(fin.costoLabor)}</span></div>
              ${fin.costoTools > 0 ? `<div class="statement-row"><span>• Costo de Herramientas / Torno:</span><span style="color: #b91c1c;">- Q${formatNumero(fin.costoTools)}</span></div>` : ""}
              <div class="statement-row" style="font-weight: 800; color: #b91c1c; border-top: 1px solid #cbd5e1; padding-top: 4px;">
                <span>(=) TOTAL COSTOS DIRECTOS:</span><span>- Q${formatNumero(fin.costosTotales)}</span>
              </div>

              <div class="statement-row statement-total" style="color: ${fin.utilidadBruta >= 0 ? '#16a34a' : '#dc2626'};">
                <span>(=) UTILIDAD BRUTA OPERATIVA DE LA ORDEN:</span>
                <span>Q${formatNumero(fin.utilidadBruta)} (${fin.margenBrutoPct.toFixed(1)}%)</span>
              </div>

              <div style="font-weight: 800; color: #0f172a; font-size: 11px; margin: 10px 0 4px 0;">III. ESTADO DE COBRO Y SALDOS</div>
              <div class="statement-row"><span>Total Facturación Neta:</span><span>Q${formatNumero(fin.ventasNetas)}</span></div>
              <div class="statement-row" style="color: #16a34a;"><span>(-) Anticipos Cobrados a la Fecha:</span><span>- Q${formatNumero(totalAnticipos)}</span></div>
              <div class="statement-row" style="font-weight: 800; color: ${saldoRestante > 0 ? '#dc2626' : '#16a34a'}; border-top: 1px dashed #cbd5e1; padding-top: 4px;">
                <span>(=) SALDO PENDIENTE POR COBRAR:</span><span>Q${formatNumero(saldoRestante)}</span>
              </div>
            </div>

            <!-- Signatures -->
            <div class="signatures">
              <div>
                <div class="sig-line">Preparado Por (Asesor / Técnico)<br/><small style="font-weight: normal; color: #64748b;">${order.mecanico || "Taller Los Pits"}</small></div>
              </div>
              <div>
                <div class="sig-line">Revisado y Autorizado (Gerencia)<br/><small style="font-weight: normal; color: #64748b;">Administración Los Pits</small></div>
              </div>
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `, workshopBranding));
    printWin.document.close();
  };


  // Revisión Antes de Entrega (Pre-Delivery Inspection Checklist) states
  const [revisionModalOrder, setRevisionModalOrder] = useState(null);
  const [revisionData, setRevisionData] = useState({
    realizadoPor: "",
    observaciones: "",
    items: {
      nivelesFluidos: false,
      aceiteMotor: false,
      refrigerante: false,
      liquidoFrenos: false,
      liquidoLimpiabrisas: false,
      torqueLlantas: false,
      presionNeumaticos: false,
      pruebaRuta: false,
      estampitaServicio: false,
      reseteoTablero: false,
      sistemaIluminacion: false,
      copaSeguridadHerramientas: false,
      vehiculoLimpio: false
    }
  });

  const abrirRevisionModal = (orden) => {
    setRevisionModalOrder(orden);
    const existing = orden.revisionPreEntrega;
    const defaultUser = usuarioActual?.nombre || usuarioActual?.user || usuarioActual?.name || "";
    
    if (existing && existing.items) {
      setRevisionData({
        realizadoPor: existing.realizadoPor || defaultUser,
        observaciones: existing.observaciones || "",
        items: {
          nivelesFluidos: !!existing.items.nivelesFluidos,
          aceiteMotor: !!existing.items.aceiteMotor,
          refrigerante: !!existing.items.refrigerante,
          liquidoFrenos: !!existing.items.liquidoFrenos,
          liquidoLimpiabrisas: !!existing.items.liquidoLimpiabrisas,
          torqueLlantas: !!existing.items.torqueLlantas,
          presionNeumaticos: !!existing.items.presionNeumaticos,
          pruebaRuta: !!existing.items.pruebaRuta,
          estampitaServicio: !!existing.items.estampitaServicio,
          reseteoTablero: !!existing.items.reseteoTablero,
          sistemaIluminacion: !!existing.items.sistemaIluminacion,
          copaSeguridadHerramientas: !!existing.items.copaSeguridadHerramientas,
          vehiculoLimpio: !!existing.items.vehiculoLimpio
        }
      });
    } else {
      setRevisionData({
        realizadoPor: defaultUser,
        observaciones: "",
        items: {
          nivelesFluidos: false,
          aceiteMotor: false,
          refrigerante: false,
          liquidoFrenos: false,
          liquidoLimpiabrisas: false,
          torqueLlantas: false,
          presionNeumaticos: false,
          pruebaRuta: false,
          estampitaServicio: false,
          reseteoTablero: false,
          sistemaIluminacion: false,
          copaSeguridadHerramientas: false,
          vehiculoLimpio: false
        }
      });
    }
  };

  const toggleSelectAllRevision = () => {
    const allChecked = Object.values(revisionData.items).every(v => v === true);
    const newItems = {};
    REVISION_ITEMS_DEF.forEach(def => {
      newItems[def.key] = !allChecked;
    });
    setRevisionData(prev => ({ ...prev, items: newItems }));
  };

  const guardarRevisionPreEntrega = (advanceStatus = true) => {
    if (!revisionModalOrder) return;
    const realizadoPorName = (revisionData.realizadoPor || "").trim();
    if (!realizadoPorName) {
      alert("Por favor ingresa el nombre de la persona que realizó la revisión.");
      return;
    }

    const itemsSafe = revisionData.items || {};
    const allChecked = Object.values(itemsSafe).every(v => v === true);

    const revisionObj = {
      completado: true,
      todoAprobado: allChecked,
      realizadoPor: realizadoPorName,
      usuarioId: usuarioActual?.id || usuarioActual?.user || "",
      fechaHora: new Date().toISOString(),
      items: { ...itemsSafe },
      observaciones: (revisionData.observaciones || "").trim()
    };

    setOrdenes(prev => {
      const safePrev = Array.isArray(prev) ? prev : [];
      const updated = safePrev.map(o => {
        if (o.id === revisionModalOrder.id) {
          let nuevoEstado = advanceStatus !== false ? "Listo para entrega" : o.estado;
          let nuevoTotal = o.total;
          let nuevaComision = o.comision;

          // If advancing to "Listo para entrega" and total is 0, attempt auto-calculation from budget
          if (nuevoEstado === "Listo para entrega" && o.total === 0) {
            const laborSum = o.presupuesto?.labor?.reduce((s, i) => s + Number(i.price || 0), 0) || 0;
            const partsSum = o.presupuesto?.parts?.reduce((s, i) => s + (Number(i.qty || 0) * Number(i.salePrice || 0)), 0) || 0;
            const servicesSum = o.presupuesto?.services?.reduce((s, i) => s + Number(i.price || 0), 0) || 0;
            const calcSubtotal = laborSum + partsSum + servicesSum;
            if (calcSubtotal > 0) {
              nuevoTotal = calcSubtotal;
              nuevaComision = calculateOrderCommission({ ...o, total: calcSubtotal });
            }
          }

          return {
            ...o,
            estado: nuevoEstado,
            total: nuevoTotal,
            comision: nuevaComision,
            revisionPreEntrega: revisionObj,
            updatedAt: new Date().toISOString()
          };
        }
        return o;
      });
      setTenantLocalStorage("ordenes", updated, tenantId);
      return updated;
    });

    const vDesc = revisionModalOrder.vehiculo || `${revisionModalOrder.marca || ""} ${revisionModalOrder.linea || ""}`;
    setRevisionModalOrder(null);
    alert(`✅ ¡Revisión Antes de Entrega registrada con éxito por ${realizadoPorName}!\n\nLa orden del vehículo (${vDesc}) ha avanzado a "Listo para Entrega".`);
  };

  // Detailed Budget Modal states
  const [budgetModalOrder, setBudgetModalOrder] = useState(null);
  const [quickAddOrder, setQuickAddOrder] = useState(null);
  const [quickProveedor, setQuickProveedor] = useState("");

  // 🔔 Trabajos externos sin costo registrado
  const [showMissingCostsPanel, setShowMissingCostsPanel] = useState(false);
  const [missingCostDrafts, setMissingCostDrafts] = useState({});
  const missingExternalCosts = getMissingExternalCosts(ordenes);
  const missingCostOrderIds = new Set(missingExternalCosts.map(m => String(m.order.id)));

  const saveExternalServiceCost = (orderId, idx, { costo, proveedor, sinCosto }) => {
    const cost = parseFloat(costo);
    if (!sinCosto && (isNaN(cost) || cost <= 0)) {
      alert("Ingresa un costo válido mayor a 0 o marca el servicio como 'Sin costo'.");
      return;
    }
    setOrdenes(prev => (Array.isArray(prev) ? prev : []).map(o => {
      if (String(o.id) !== String(orderId) || !o.presupuesto) return o;
      const services = [...(o.presupuesto.services || [])];
      if (!services[idx]) return o;
      services[idx] = {
        ...services[idx],
        purchasePrice: sinCosto ? (parseFloat(services[idx].purchasePrice) || 0) : cost,
        proveedor: (proveedor ?? services[idx].proveedor ?? "").trim(),
        sinCosto: !!sinCosto
      };
      return { ...o, presupuesto: { ...o.presupuesto, services }, updatedAt: new Date().toISOString() };
    }));
    setMissingCostDrafts(prev => {
      const next = { ...prev };
      delete next[`${orderId}_${idx}`];
      return next;
    });
  };
  const [quickType, setQuickType] = useState("part");
  const [quickDesc, setQuickDesc] = useState("");
  const [quickQty, setQuickQty] = useState("1");
  const [quickCost, setQuickCost] = useState("");
  const [quickPrice, setQuickPrice] = useState("");
  const [quickSuggestions, setQuickSuggestions] = useState([]);
  const [quickShowSuggestions, setQuickShowSuggestions] = useState(false);
  const [currentBudget, setCurrentBudget] = useState({ labor: [], parts: [], services: [], discount: 0 });
  const [inputDiscount, setInputDiscount] = useState("0");
  const [discountType, setDiscountType] = useState("percent"); // "percent" or "fixed"
  const [inputLaborDesc, setInputLaborDesc] = useState("");
  const [inputLaborPrice, setInputLaborPrice] = useState("");
  
  // Parts double pricing and quantity states
  const [inputPartDesc, setInputPartDesc] = useState("");
  const [inputPartQty, setInputPartQty] = useState("1");
  const [inputPartPurchasePrice, setInputPartPurchasePrice] = useState("");
  const [inputPartSalePrice, setInputPartSalePrice] = useState("");
  const [showPartSuggestions, setShowPartSuggestions] = useState(false);
  
  const [inputServiceDesc, setInputServiceDesc] = useState("");
  const [inputServicePrice, setInputServicePrice] = useState("");
  const [inputServicePurchasePrice, setInputServicePurchasePrice] = useState("");
  const [inputServiceProveedor, setInputServiceProveedor] = useState("");
  
  const [cajeroComisionApplies, setCajeroComisionApplies] = useState(false);
  const [budgetCajeroComisionApplies, setBudgetCajeroComisionApplies] = useState(false);
  // 📝 Notas y aclaraciones del presupuesto (editables desde "Editar Presupuesto")
  const [budgetNotas, setBudgetNotas] = useState("");
  // 💸 Pago / anticipo / crédito al proveedor de un repuesto o servicio externo del presupuesto
  const [pagoProveedorTarget, setPagoProveedorTarget] = useState(null); // { seccion: "parts" | "services", idx }
  const budgetNotasOrdenIdRef = useRef(null);
  useEffect(() => {
    const id = budgetModalOrder ? String(budgetModalOrder.id) : null;
    if (id !== budgetNotasOrdenIdRef.current) {
      budgetNotasOrdenIdRef.current = id;
      setBudgetNotas(budgetModalOrder ? (budgetModalOrder.notasPresupuesto || "") : "");
    }
  }, [budgetModalOrder]);
  
  const [inputInsumoDesc, setInputInsumoDesc] = useState("");
  const [inputInsumoQty, setInputInsumoQty] = useState("1");
  const [inputInsumoPurchasePrice, setInputInsumoPurchasePrice] = useState("");
  const [inputInsumoSalePrice, setInputInsumoSalePrice] = useState("");
  
  const [inputToolDesc, setInputToolDesc] = useState("");
  const [inputToolQty, setInputToolQty] = useState("1");
  const [inputToolPrice, setInputToolPrice] = useState("");
  
  // Diagnostic photos state
  const [diagnosticPhotos, setDiagnosticPhotos] = useState([]);
  
  // Formal budget preview state
  const [presupuestoFormalOrder, setPresupuestoFormalOrder] = useState(null);
  const [recepcionFormalOrder, setRecepcionFormalOrder] = useState(null);
  // Fecha que se imprime en el presupuesto: por defecto la fecha de impresión (hoy), editable por el usuario
  const fechaLocalHoyISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const [presupuestoFechaImpresion, setPresupuestoFechaImpresion] = useState(fechaLocalHoyISO());
  useEffect(() => {
    if (presupuestoFormalOrder?.id !== undefined) setPresupuestoFechaImpresion(fechaLocalHoyISO());
  }, [presupuestoFormalOrder?.id]);
  const formatFechaISOaGT = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? `${m[3]}/${m[2]}/${m[1]}` : new Date().toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  
  const [selectedFullPhoto, setSelectedFullPhoto] = useState(null);
  const [searchQuery, setSearchQuery] = useState(() => leerEncargoMovil("buscar_taller") || "");
  // 📱 En celular el formulario de nueva orden se abre con un botón (o desde Inicio → "Nueva orden")
  const esMovil = useEsMovil();
  const [formMovilAbierto, setFormMovilAbierto] = useState(() => leerEncargoMovil("nueva_orden") === "1");
  useEffect(() => { borrarEncargosMovil(["buscar_taller", "nueva_orden"]); }, []);

  const partSuggestions = inputPartDesc.trim()
    ? [
        ...(workshopInventory || []).map(item => ({ ...item, isAccessory: false })),
        ...(accesoriosInventory || []).map(item => ({ ...item, isAccessory: true }))
      ].filter(item => 
        (item.name || "").toLowerCase().includes(inputPartDesc.toLowerCase()) || 
        (item.code || "").toLowerCase().includes(inputPartDesc.toLowerCase())
      )
    : [];

  const [orderFilterTab, setOrderFilterTab] = useState("activos"); // 'activos' or 'entregados'
  const [editingBilledOrder, setEditingBilledOrder] = useState(null);

  const userRolLower = String(usuarioActual?.rol || "").toLowerCase().trim();
  const isWorker = userRolLower === "mecanico" || userRolLower === "mecánico";
  const isAdmin = !usuarioActual || !usuarioActual.rol || userRolLower.includes("admin") || userRolLower.includes("gerente") || userRolLower.includes("jefe");
  const isManager = isAdmin || userRolLower.includes("cajero") || userRolLower.includes("taller");
  // 📝 Colaboradores con acceso a Taller (no mecánicos) también pueden ingresar órdenes nuevas
  const puedeIngresarOrdenes = isManager || puedeCrearOrdenes(usuarioActual, "taller");

  // ❌ / ✂️ Respuesta del cliente al presupuesto (no autoriza / autoriza parcialmente)
  const confirmarAutorizacionCliente = (datos) => {
    const modal = autorizacionModal;
    if (!modal?.orden) return;
    const base = ordenes.find(x => String(x.id) === String(modal.orden.id)) || modal.orden;
    const ahora = new Date().toISOString();
    const usuarioNombre = usuarioActual?.nombre || usuarioActual?.user || "";
    const previos = Array.isArray(base.cotizacionesNoAutorizadas) ? base.cotizacionesNoAutorizadas : [];

    if (datos.modo === "total") {
      const cobro = Math.max(0, parseFloat(datos.cobroDiagnostico) || 0);
      const registro = crearRegistroNoAutorizado({
        tipo: "total",
        lineas: datos.lineasNoAutorizadas,
        motivo: datos.motivo,
        usuario: usuarioNombre,
        cobroDiagnostico: cobro,
        totalCotizado: totalesPresupuesto(base.presupuesto).total
      });
      const presupuestoDiagnostico = {
        labor: cobro > 0 ? [{ desc: "Diagnóstico (cliente no autorizó la reparación)", price: cobro, mecanico: base.mecanico || "" }] : [],
        parts: [], services: [], insumos: [], tools: [],
        discount: 0, discountType: "percent", discountFixed: 0
      };
      let actualizada = {
        ...base,
        presupuestoOriginal: base.presupuesto || null,
        presupuesto: presupuestoDiagnostico,
        total: cobro,
        cotizacionesNoAutorizadas: [...previos, registro],
        reparacionNoAutorizada: true,
        diagnosticoAutorizado: true,
        updatedAt: ahora
      };
      actualizada.comision = cobro > 0 ? calculateOrderCommission(actualizada) : 0;

      if (cobro > 0) {
        setOrdenes(prev => (prev || []).map(o => String(o.id) === String(base.id) ? actualizada : o));
        setAutorizacionModal(null);
        // Abrir la ventana de cobro para cerrar la orden con el diagnóstico
        setCheckoutOrder({ ...actualizada, cajeroComisionApplies: actualizada.cajeroComisionApplies === true });
        setCheckoutNit(actualizada.nit || "C/F");
        setCheckoutNombreFacturacion(actualizada.nombreFacturacion || "");
        setCheckoutPayments({ efectivo: "", transferencia: "", cheque: "", tarjeta: "", credito: "" });
        setSelectedPaymentMethods([]);
      } else {
        actualizada = {
          ...actualizada,
          estado: "Entregado",
          formaPago: {},
          formaPagoDesc: "SIN COBRO - Cliente no autorizó la reparación",
          cajero: usuarioActual?.user || "",
          fecha: ahora
        };
        setOrdenes(prev => (prev || []).map(o => String(o.id) === String(base.id) ? actualizada : o));
        setAutorizacionModal(null);
        alert("La orden se cerró sin cobro. Lo cotizado quedó registrado en el historial del vehículo.");
      }
      return;
    }

    // Autorización parcial
    const nuevoPresupuesto = filtrarPresupuesto(base.presupuesto, datos.idsAutorizados);
    const registro = crearRegistroNoAutorizado({
      tipo: "parcial",
      lineas: datos.lineasNoAutorizadas,
      motivo: datos.motivo,
      usuario: usuarioNombre,
      totalCotizado: totalesPresupuesto(base.presupuesto).total
    });
    const actualizada = {
      ...base,
      presupuesto: nuevoPresupuesto,
      total: totalesPresupuesto(nuevoPresupuesto).total,
      cotizacionesNoAutorizadas: [...previos, registro],
      autorizacionParcial: true,
      diagnosticoAutorizado: true,
      updatedAt: ahora
    };
    actualizada.comision = calculateOrderCommission(actualizada);
    setOrdenes(prev => (prev || []).map(o => String(o.id) === String(base.id) ? actualizada : o));
    setAutorizacionModal(null);
    alert(`Autorización parcial guardada. Nuevo total: ${formatMoney(actualizada.total)}.\nLo no autorizado (${formatMoney(registro.totalNoAutorizado)}) quedó registrado en el historial del vehículo. Ya puedes pasar la orden a "En proceso de reparación".`);
  };

  const abrirCobroDiagnostico = (o) => {
    if (!isManager) {
      alert("Solo el personal administrativo o cajero puede cobrar.");
      return;
    }
    setCheckoutOrder({ ...o, cajeroComisionApplies: o.cajeroComisionApplies === true });
    setCheckoutNit(o.nit || "C/F");
    setCheckoutNombreFacturacion(o.nombreFacturacion || "");
    setCheckoutPayments({ efectivo: "", transferencia: "", cheque: "", tarjeta: "", credito: "" });
    setSelectedPaymentMethods([]);
  };

  const guardarBilledOrderEdit = (updatedObj) => {
    if (!updatedObj) return;

    const finalFecha = updatedObj.fechaInput 
      ? new Date(updatedObj.fechaInput + "T12:00:00").toISOString() 
      : (updatedObj.fecha || new Date().toISOString());

    const newComision = calculateOrderCommission(updatedObj);
    const updatedWithComm = { 
      ...updatedObj, 
      fecha: finalFecha,
      comision: newComision, 
      updatedAt: new Date().toISOString() 
    };
    delete updatedWithComm.fechaInput;

    setOrdenes(prev => (prev || []).map(o => o.id === updatedWithComm.id ? updatedWithComm : o));

    // Also sync linked carwash entry if any
    if (setCarwash) {
      setCarwash(prev => (prev || []).map(c => {
        if (String(c.tallerOrderId) === String(updatedWithComm.id)) {
          return {
            ...c,
            fecha: finalFecha,
            cliente: updatedWithComm.cliente,
            telefono: updatedWithComm.telefono,
            nit: updatedWithComm.nit,
            nombreFacturacion: updatedWithComm.nombreFacturacion,
            vehiculo: {
              placa: updatedWithComm.placa,
              marca: updatedWithComm.marca,
              linea: updatedWithComm.linea,
              color: updatedWithComm.color
            }
          };
        }
        return c;
      }));
    }

    // Sync linked purchases/expenses in compras
    if (setCompras) {
      setCompras(prev => (prev || []).map(comp => {
        const isLinkedByOrder = String(comp.ordenId || comp.tallerOrderId || comp.presupuestoId) === String(updatedWithComm.id);
        const isLinkedByPlaca = comp.placa && String(comp.placa).toUpperCase().trim() === String(updatedWithComm.placa).toUpperCase().trim();
        if (isLinkedByOrder || isLinkedByPlaca) {
          return { ...comp, fecha: finalFecha, updatedAt: new Date().toISOString() };
        }
        return comp;
      }));
    }

    // Sync linked accounts receivable / payable
    if (setCuentasPorCobrar) {
      setCuentasPorCobrar(prev => (prev || []).map(c => {
        if (String(c.tallerOrderId || c.ordenId) === String(updatedWithComm.id)) {
          return { ...c, fecha: finalFecha, updatedAt: new Date().toISOString() };
        }
        return c;
      }));
    }
    if (setCuentasPorPagar) {
      setCuentasPorPagar(prev => (prev || []).map(p => {
        if (String(p.tallerOrderId || p.ordenId) === String(updatedWithComm.id)) {
          return { ...p, fecha: finalFecha, updatedAt: new Date().toISOString() };
        }
        return p;
      }));
    }

    setEditingBilledOrder(null);
    alert("¡Orden y presupuesto facturado actualizados con éxito por Administración!");
  };

  // Filter orders by search query, tab and role
  const filteredOrdenes = ordenes.filter(o => {
    const query = searchQuery.toLowerCase().trim();

    // If user is searching with text, include BOTH active and delivered orders!
    if (!query) {
      if (orderFilterTab === "activos") {
        if (o.estado === "Entregado") return false;
      } else {
        if (o.estado !== "Entregado") return false;
      }
    }

    // If mechanic/worker role, show orders assigned to them, created by them, or unassigned
    if (isWorker) {
      const userClean = (usuarioActual?.user || "").toLowerCase().trim();
      const mecaClean = (o.mecanico || "").toLowerCase().trim();
      const creadorClean = (o.creadoPor || "").toLowerCase().trim();

      const isAssigned = mecaClean && (mecaClean === userClean || mecaClean.includes(userClean) || userClean.includes(mecaClean));
      const isCreator = creadorClean && creadorClean === userClean;
      const isUnassigned = !mecaClean;

      if (!isAssigned && !isCreator && !isUnassigned) {
        return false;
      }
    }
    
    if (!query) return true;

    const matchesSearch = 
      (o.cliente || "").toLowerCase().includes(query) ||
      formatVehicleText(o.vehiculo).toLowerCase().includes(query) ||
      (o.mecanico || "").toLowerCase().includes(query) ||
      (o.placa || "").toLowerCase().includes(query) ||
      (o.nit || "").toLowerCase().includes(query) ||
      (o.telefono || "").toLowerCase().includes(query) ||
      String(o.id).includes(query);
      
    return matchesSearch;
  }).sort((a, b) => {
    // 📅 Stable Sort by creation date / ID: ensures editing or advancing an order never jumps its physical position
    const timeA = a.fecha ? new Date(a.fecha).getTime() : 0;
    const timeB = b.fecha ? new Date(b.fecha).getTime() : 0;
    if (timeB !== timeA) return timeB - timeA;
    // Fallback: higher numeric ID = more recently created
    return String(b.id || "").localeCompare(String(a.id || ""), undefined, { numeric: true });
  });

  const handlePhotoChange = (e) => {
    const files = Array.from(e.target.files);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.src = reader.result;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const max_size = 600; // Limit image dimensions to save space in localStorage
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > max_size) {
              height *= max_size / width;
              width = max_size;
            }
          } else {
            if (height > max_size) {
              width *= max_size / height;
              height = max_size;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL("image/jpeg", 0.7); // 70% quality jpeg
          setFotos((prev) => [...prev, compressedBase64]);
        };
      };
      reader.readAsDataURL(file);
    });
  };

  const handleTelefonoInput = (val) => {
    setTelefono(val);
    if (!val.trim()) {
      setSuggestions([]);
      setActiveFieldSuggestions(null);
      return;
    }
    
    const matches = (clientes || []).filter(c => 
      c.telefono?.includes(val) || 
      c.nombre?.toLowerCase().includes(val.toLowerCase())
    );

    // If exact match on a COMPLETE phone number (≥8 dígitos), autofill client details.
    // Evita autollenar con clientes que tienen teléfonos cortos (ej. "4") mientras se escribe.
    const typedDigits = val.replace(/\D/g, "");
    const exactMatch = typedDigits.length >= 8
      ? (clientes || []).find(c => String(c.telefono || "").replace(/\D/g, "") === typedDigits)
      : null;
    if (exactMatch) {
      if (!cliente.trim()) {
        setCliente(exactMatch.nombre || "");
      }
      if (exactMatch.nit && !nit.trim()) setNit(exactMatch.nit);
      if (exactMatch.nombreFacturacion && !nombreFacturacion.trim()) setNombreFacturacion(exactMatch.nombreFacturacion);
    }
    
    setSuggestions(matches.slice(0, 5));
    setActiveFieldSuggestions("telefono");
  };

  const applySelectedVehicle = (v) => {
    if (v.placa) {
      const parsed = parsePlate(v.placa);
      setPlatePrefix(parsed.prefix);
      setPlateNumber(parsed.number);
    }
    if (v.marca) setMarca(v.marca);
    if (v.linea) setLinea(v.linea);
    if (v.color) setColor(v.color);
    if (v.anio || v.modelo) setAnio(v.anio || v.modelo);
    if (v.chasis) setChasis(v.chasis);
    setClientVehiclesModalData({ isOpen: false, clienteNombre: "", vehicles: [] });
  };

  const selectClienteSuggestion = (c) => {
    setTelefono(c.telefono || "");
    setCliente(c.nombre || "");
    if (c.nit) setNit(c.nit);
    if (c.nombreFacturacion) setNombreFacturacion(c.nombreFacturacion);
    setActiveFieldSuggestions(null);

    // Look up vehicles for this client
    const cVehicles = findVehiclesForClient({
      clienteNombre: c.nombre,
      clienteTelefono: c.telefono,
      clienteId: c.id,
      vehiculos,
      ordenes,
      carwash
    });

    if (cVehicles.length === 1) {
      applySelectedVehicle(cVehicles[0]);
    } else if (cVehicles.length > 1) {
      setClientVehiclesModalData({
        isOpen: true,
        clienteNombre: c.nombre,
        vehicles: cVehicles
      });
    }
  };

  const handlePlacaInput = (val) => {
    setPlateNumber(val.toUpperCase());
    const fullPlc = platePrefix === "Extranjera" ? val : `${platePrefix}-${val}`;
    if (!val.trim()) {
      setSuggestions([]);
      setActiveFieldSuggestions(null);
      return;
    }
    
    const matches = (vehiculos || []).filter(v => 
      v.placa?.toLowerCase().includes(fullPlc.toLowerCase()) || v.placa?.toLowerCase().includes(val.toLowerCase())
    );
    
    setSuggestions(matches.slice(0, 5));
    setActiveFieldSuggestions("placa");
  };

  const handleChasisInput = (val) => {
    setChasis(val.toUpperCase());
    if (!val.trim()) {
      setSuggestions([]);
      setActiveFieldSuggestions(null);
      return;
    }
    
    const matches = (vehiculos || []).filter(v => 
      v.chasis?.toLowerCase().includes(val.toLowerCase())
    );
    
    setSuggestions(matches.slice(0, 5));
    setActiveFieldSuggestions("chasis");
  };

  const selectVehiculoSuggestion = (v) => {
    if (v.placa) {
      const parsed = parsePlate(v.placa);
      setPlatePrefix(parsed.prefix);
      setPlateNumber(parsed.number);
    } else {
      setPlatePrefix("P");
      setPlateNumber("");
    }
    setChasis(v.chasis || "");
    setMarca(v.marca || "");
    setLinea(v.linea || "");
    if (v.anio) setAnio(v.anio);
    if (v.color) setColor(v.color);
    
    if (v.clienteTelefono) {
      if (!telefono.trim()) setTelefono(v.clienteTelefono);
      const owner = (clientes || []).find(c => c.telefono === v.clienteTelefono);
      if (owner) {
        if (!cliente.trim()) setCliente(owner.nombre || "");
        if (owner.nit && !nit.trim()) setNit(owner.nit);
        if (owner.nombreFacturacion && !nombreFacturacion.trim()) setNombreFacturacion(owner.nombreFacturacion);
      }
    }
    
    setActiveFieldSuggestions(null);
  };

  const registrarClienteYVehiculo = (order) => {
    const tel = order.telefono?.trim();
    if (tel && typeof setClientes === "function") {
      setClientes(prev => {
        const safePrev = Array.isArray(prev) ? prev : [];
        const exists = safePrev.find(c => c.telefono === tel);
        const updated = exists ? safePrev.map(c => c.telefono === tel ? {
          ...c,
          nombre: order.cliente.trim(),
          nit: order.nit || c.nit,
          nombreFacturacion: order.nombreFacturacion || c.nombreFacturacion
        } : c) : [...safePrev, {
          telefono: tel,
          nombre: order.cliente.trim(),
          nit: order.nit || "C/F",
          nombreFacturacion: order.nombreFacturacion || "",
          fechaRegistro: new Date().toISOString(),
          _isNewOffline: true,
          isOfflineCreated: true
        }];
        setTenantLocalStorage("clientes", updated, tenantId);
        return updated;
      });
    }

    const plc = order.placa?.toUpperCase()?.trim();
    const chs = order.chasis?.toUpperCase()?.trim();
    if ((plc || chs) && typeof setVehiculos === "function") {
      setVehiculos(prev => {
        const safePrev = Array.isArray(prev) ? prev : [];
        const matchIndex = safePrev.findIndex(v => 
          (plc && v.placa === plc) || (chs && v.chasis === chs)
        );
        const updated = matchIndex > -1 ? safePrev.map((v, idx) => idx === matchIndex ? {
          ...v,
          placa: plc || v.placa,
          chasis: chs || v.chasis,
          marca: order.marca.trim(),
          linea: order.linea.trim(),
          anio: order.anio || v.anio,
          color: order.color || v.color,
          clienteTelefono: tel || v.clienteTelefono
        } : v) : [...safePrev, {
          placa: plc || "",
          chasis: chs || "",
          marca: order.marca.trim(),
          linea: order.linea.trim(),
          anio: order.anio || "",
          color: order.color || "",
          clienteTelefono: tel || "",
          fechaRegistro: new Date().toISOString(),
          _isNewOffline: true,
          isOfflineCreated: true
        }];
        setTenantLocalStorage("vehiculos", updated, tenantId);
        return updated;
      });
    }
  };

  const guardarEdicionIngreso = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editingEntryOrder) return;
    
    // Use parsePlate on the live .placa value — the form updates .placa directly,
    // so .plateNumber/.platePrefix (set when the dialog opened) are stale after edits.
    const parsedPlate = parsePlate(editingEntryOrder.placa || "");
    const cleanNum = (parsedPlate.number || editingEntryOrder.placa || "").trim().toUpperCase();
    const pref = parsedPlate.prefix || "P";

    const clienteVal = (editingEntryOrder.cliente || "").trim();
    const telVal = (editingEntryOrder.telefono || "").trim();
    const marcaVal = (editingEntryOrder.marca || "").trim();
    const lineaVal = (editingEntryOrder.linea || "").trim();

    if (!clienteVal || !cleanNum) {
      alert("Por favor completa el nombre del cliente y la placa del vehículo.");
      return;
    }

    const fullPlaca = pref === "Extranjera" ? cleanNum : (cleanNum.includes("-") ? cleanNum : `${pref}-${cleanNum}`);

    // Track the original plate (before any edits) so we can update old references
    const originalPlaca = (editingEntryOrder._originalPlaca || editingEntryOrder.placa || "").toUpperCase().trim();
    const placaChanged = originalPlaca && originalPlaca !== fullPlaca.toUpperCase().trim();

    const updatedOrder = {
      ...editingEntryOrder,
      cliente: clienteVal,
      telefono: telVal,
      placa: fullPlaca,
      marca: marcaVal || "Marca",
      linea: lineaVal || "Línea",
      anio: (editingEntryOrder.anio || "").trim(),
      color: (editingEntryOrder.color || "").trim(),
      kilometraje: (editingEntryOrder.kilometraje || "").trim(),
      chasis: (editingEntryOrder.chasis || "").toUpperCase().trim(),
      nit: (editingEntryOrder.nit || "").trim() || "C/F",
      nombreFacturacion: (editingEntryOrder.nombreFacturacion || "").trim(),
      garantia: buildGarantiaObject(editingEntryOrder.garantia),
      vehiculo: `${marcaVal || "Marca"} ${lineaVal || "Línea"} (${fullPlaca})`,
      updatedAt: new Date().toISOString()
    };
    // Remove stale helper properties that should not persist in the order data
    delete updatedOrder.plateNumber;
    delete updatedOrder.platePrefix;
    delete updatedOrder._originalPlaca;

    // Update this order (and propagate plate change to other orders with the same old plate)
    setOrdenes(prev => (prev || []).map(o => {
      if (o.id === editingEntryOrder.id) return updatedOrder;
      // If plate changed, also update any other orders that had the old plate
      if (placaChanged && o.placa && o.placa.toUpperCase().trim() === originalPlaca) {
        return {
          ...o,
          placa: fullPlaca,
          vehiculo: typeof o.vehiculo === "string" && o.vehiculo.includes(originalPlaca)
            ? o.vehiculo.replace(new RegExp(originalPlaca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), fullPlaca)
            : `${o.marca || "Marca"} ${o.linea || "Línea"} (${fullPlaca})`,
          updatedAt: new Date().toISOString()
        };
      }
      return o;
    }));

    // Update the vehicle record: when plate changed, find by OLD plate; otherwise by new plate
    if ((fullPlaca || updatedOrder.chasis) && typeof setVehiculos === "function") {
      setVehiculos(prev => {
        const safePrev = Array.isArray(prev) ? prev : [];
        const matchIndex = safePrev.findIndex(v => {
          if (placaChanged && originalPlaca && v.placa?.toUpperCase()?.trim() === originalPlaca) return true;
          if (fullPlaca && v.placa?.toUpperCase()?.trim() === fullPlaca.toUpperCase().trim()) return true;
          if (updatedOrder.chasis && v.chasis?.toUpperCase()?.trim() === updatedOrder.chasis) return true;
          return false;
        });
        const vehicleData = {
          placa: fullPlaca,
          chasis: updatedOrder.chasis || "",
          marca: (marcaVal || "Marca").trim(),
          linea: (lineaVal || "Línea").trim(),
          anio: updatedOrder.anio || "",
          color: updatedOrder.color || "",
          clienteTelefono: telVal || ""
        };
        const updated = matchIndex > -1
          ? safePrev.map((v, idx) => idx === matchIndex ? { ...v, ...vehicleData } : v)
          : [...safePrev, { ...vehicleData, fechaRegistro: new Date().toISOString(), _isNewOffline: true, isOfflineCreated: true }];
        setTenantLocalStorage("vehiculos", updated, tenantId);
        return updated;
      });
    }

    // Also register/update the client record
    if (typeof registrarClienteYVehiculo === "function") {
      // Only use registrarClienteYVehiculo for client registration (not vehicle — handled above)
      const tel = updatedOrder.telefono?.trim();
      if (tel && typeof setClientes === "function") {
        setClientes(prevClientes => {
          const safePrev = Array.isArray(prevClientes) ? prevClientes : [];
          const exists = safePrev.find(c => c.telefono === tel);
          const updatedClientes = exists ? safePrev.map(c => c.telefono === tel ? {
            ...c,
            nombre: clienteVal,
            nit: updatedOrder.nit || c.nit,
            nombreFacturacion: updatedOrder.nombreFacturacion || c.nombreFacturacion
          } : c) : [...safePrev, {
            telefono: tel,
            nombre: clienteVal,
            nit: updatedOrder.nit || "C/F",
            nombreFacturacion: updatedOrder.nombreFacturacion || "",
            fechaRegistro: new Date().toISOString(),
            _isNewOffline: true,
            isOfflineCreated: true
          }];
          setTenantLocalStorage("clientes", updatedClientes, tenantId);
          return updatedClientes;
        });
      }
    }

    // Also update carwash records if plate changed
    if (placaChanged && typeof setCarwash === "function") {
      setCarwash(prev => (prev || []).map(c => {
        if (!c || !c.placa) return c;
        if (c.placa.toUpperCase().trim() === originalPlaca) {
          return {
            ...c,
            placa: fullPlaca,
            vehiculo: typeof c.vehiculo === "string" && c.vehiculo.includes(originalPlaca)
              ? c.vehiculo.replace(new RegExp(originalPlaca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), fullPlaca)
              : c.vehiculo,
            updatedAt: new Date().toISOString()
          };
        }
        return c;
      }));
    }

    setEditingEntryOrder(null);
    alert("¡Datos del vehículo e ingreso actualizados con éxito!");
  };

  const removePhoto = (index) => {
    setFotos((prev) => prev.filter((_, i) => i !== index));
  };

  const crearOrden = (e) => {
    e.preventDefault();

    const cleanNum = plateNumber.trim().toUpperCase();
    if (!cliente.trim() || !telefono.trim() || !cleanNum || !marca.trim() || !linea.trim()) {
      alert("Completa todos los campos obligatorios (Placa, Cliente, Teléfono, Marca y Línea).");
      return;
    }

    if (!motivosIngreso || motivosIngreso.length === 0) {
      alert("Debes seleccionar al menos un motivo de ingreso.");
      return;
    }

    const fullPlaca = platePrefix === "Extranjera" ? cleanNum : `${platePrefix}-${cleanNum}`;
    const valorPrecio = parseFloat(precio) || 0;
    const comision = (valorPrecio * (parseFloat(comisionMecanico) || 10)) / 100;

    const motivosString = motivosIngreso.join(" / ");

    if (garantiaForm.activa && !garantiaForm.tecnico) {
      alert("Selecciona el técnico al que se aplicará la penalización por garantía.");
      return;
    }
    const garantiaObj = buildGarantiaObject(garantiaForm);

    const nueva = {
      id: `ord_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      _isNewOffline: true,
      isOfflineCreated: true,
      cliente: cliente.trim(),
      telefono: telefono.trim(),
      placa: fullPlaca,
      marca: marca.trim(),
      linea: linea.trim(),
      anio: anio.trim(),
      color: color.trim(),
      kilometraje: kilometraje.trim(),
      chasis: chasis.toUpperCase().trim(),
      combustible,
      luces,
      motivosIngreso,
      motivoIngreso: motivosString,
      trabajo: motivosString, // Retrocompatibilidad
      vehiculo: `${marca.trim()} ${linea.trim()} (${fullPlaca})`, // Retrocompatibilidad
      mecanico,
      creadoPor: usuarioActual?.user || "",
      fotos: fotos,
      estado: "En recepción",
      total: valorPrecio,
      comision,
      diagnosticoAutorizado: false,
      fecha: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nit: nit.trim() || "C/F",
      nombreFacturacion: nombreFacturacion.trim(),
      checklist,
      cajeroComisionApplies,
      ...(garantiaObj ? { garantia: garantiaObj } : {})
    };

    // Save the order immediately (synchronous)
    setOrdenes(prev => {
      const safePrev = Array.isArray(prev) ? prev : [];
      const exists = safePrev.some(o => String(o.id) === String(nueva.id));
      const updated = exists ? safePrev : [nueva, ...safePrev];
      setTenantLocalStorage("ordenes", updated, tenantId);
      try {
        const activeTenant = (tenantId || "lospits").toLowerCase().trim();
        syncKeyToCloud(`${activeTenant}_ordenes`, updated);
      } catch (e) {}
      return updated;
    });
    registrarClienteYVehiculo(nueva);

    // Capture description for notifications before state is cleared
    const vehDesc = nueva.vehiculo;
    const cliNombre = nueva.cliente;

    // === DEFERRED RESET ===
    // Use setTimeout(0) to guarantee this runs AFTER any onBlur handlers
    // that may have fired during the button click and re-filled fields.
    // onBlur fires synchronously before onSubmit; setTimeout(0) runs after both.
    setTimeout(() => {
      // Reset all form state
      setCliente("");
      setTelefono("");
      setPlatePrefix("P");
      setPlateNumber("");
      setMarca("");
      setLinea("");
      setAnio("");
      setColor("");
      setKilometraje("");
      setChasis("");
      setCombustible(50);
      setLuces([]);
      setMecanico("");
      setPrecio("");
      setFotos([]);
      setNit("");
      setNombreFacturacion("");
      setMotivosIngreso([]);
      setInputMotivo("");
      setCajeroComisionApplies(false);
      setGarantiaForm(EMPTY_GARANTIA);
      setActiveFieldSuggestions(null);
      setSuggestions([]);

      const initCheck = {};
      defaultChecklistItems.forEach(item => {
        initCheck[item.id] = { status: "Bueno", note: "" };
      });
      setChecklist(initCheck);

      // Reset uncontrolled DOM elements
      try {
        const photosInput = document.getElementById("taller-photos-input");
        if (photosInput) photosInput.value = "";
        const customWarningInput = document.getElementById("custom-warning-label");
        if (customWarningInput) customWarningInput.value = "";
      } catch (err) {}

      // Show inline success banner
      setIngresoExitosoMsg({ vehiculo: vehDesc, cliente: cliNombre });
      setTimeout(() => setIngresoExitosoMsg(null), 7000);

      // Force React to destroy and recreate the entire form DOM
      setFormResetKey(prev => prev + 1);

      // Switch view to show the new order
      setOrderFilterTab("activos");

      // Show confirmation alert after React has painted
      setTimeout(() => {
        alert(`🚗 ¡Vehículo Ingresado con Éxito!\n\n` +
              `• Vehículo: ${vehDesc}\n` +
              `• Cliente: ${cliNombre}\n` +
              `• Estado: En recepción\n\n` +
              `La orden se ha creado en 'Trabajos en Proceso'.`);
      }, 200);
    }, 0);
  };

  const cambiarEstado = (id, nuevoEstado) => {
    let cancelado = false;
    const nuevasOrdenes = ordenes.map((o) => {
      if (o.id === id) {
        let nuevoTotal = o.total;
        let nuevaComision = o.comision;

        // Validation: Only manager can set Entregado (since it closes/bills)
        if (nuevoEstado === "Entregado") {
          if (!isManager) {
            alert("Solo el personal administrativo o cajero puede marcar un vehículo como Entregado.");
            cancelado = true;
            return o;
          }
          if (o.total === 0) {
            // Must have a price before checking out!
            const inputPrecio = prompt("El trabajo se facturará. Ingresa el precio final de facturación (Q):", "");
            if (inputPrecio === null || inputPrecio.trim() === "") {
              alert("Debes ingresar un precio para facturar el trabajo.");
              cancelado = true;
              return o;
            }
            const valorPrecio = parseFloat(inputPrecio);
            if (isNaN(valorPrecio) || valorPrecio <= 0) {
              alert("Precio inválido.");
              cancelado = true;
              return o;
            }
            nuevoTotal = valorPrecio;
          }
          // Open split payment modal instead of directly updating order state!
          setCheckoutOrder({ ...o, total: nuevoTotal, cajeroComisionApplies: o.cajeroComisionApplies === true });
          setCheckoutNit(o.nit || "C/F");
          setCheckoutNombreFacturacion(o.nombreFacturacion || "");
          setCheckoutPayments({ efectivo: "", transferencia: "", cheque: "", tarjeta: "", credito: "" });
          setSelectedPaymentMethods([]);
          cancelado = true;
          return o;
        }

        // Validation: Must have a mechanic assigned if moving out of "En recepción"
        if (nuevoEstado !== "En recepción" && !o.mecanico) {
          alert("Debes asignar un mecánico antes de avanzar el estado del vehículo.");
          cancelado = true;
          return o;
        }

        // Validation: Must have a detailed budget before transitioning to "En espera de autorización"
        if (nuevoEstado === "En espera de autorización" && o.total === 0) {
          alert("Debes elaborar el presupuesto detallado de mano de obra, repuestos y servicios antes de solicitar autorización.");
          setBudgetModalOrder(o);
          setCurrentBudget(o.presupuesto || { labor: [], parts: [], services: [], discount: 0 });
          setInputDiscount(o.presupuesto?.discount?.toString() || "0");
          cancelado = true;
          return o;
        }

        // Validation: Must complete Revisión antes de entrega before moving to Listo para entrega
        if (nuevoEstado === "Revisión antes de entrega") {
          abrirRevisionModal(o);
        }

        if (nuevoEstado === "Listo para entrega" && getPasosActivos(workshopBranding, "taller").includes("Revisión antes de entrega") && (!o.revisionPreEntrega || !o.revisionPreEntrega.completado)) {
          alert("Debes realizar la 'Revisión Antes de Entrega' y completar la lista de chequeo antes de marcar el vehículo como Listo para Entrega.");
          abrirRevisionModal(o);
          cancelado = true;
          return o;
        }

        // Validation: Must have a price when transitioning to "Listo para entrega"
        if (nuevoEstado === "Listo para entrega" && o.total === 0) {
          const inputPrecio = prompt(`El trabajo cambiará a "${nuevoEstado}". Ingresa el precio final de facturación (Q):`, "");
          if (inputPrecio === null || inputPrecio.trim() === "") {
            alert("Debes ingresar un precio para facturar el trabajo.");
            cancelado = true;
            return o;
          }
          const valorPrecio = parseFloat(inputPrecio);
          if (isNaN(valorPrecio) || valorPrecio <= 0) {
            alert("Precio inválido. Debe ser un número mayor a 0 para facturar.");
            cancelado = true;
            return o;
          }
          nuevoTotal = valorPrecio;
          nuevaComision = calculateOrderCommission({ ...o, total: valorPrecio });
        }

        // Sync: Create linked wash in Carwash module if transitioning to "En proceso de lavado"
        if (nuevoEstado === "En proceso de lavado") {
          const alreadyLinked = (carwash || []).some(c => String(c.tallerOrderId) === String(o.id));
          if (!alreadyLinked) {
            const carwashServices = o.presupuesto?.services?.filter(s => s.desc.startsWith("Carwash:")) || [];
            
            if (carwashServices.length > 0) {
              const newWashes = carwashServices.map((s, idx) => {
                const presetTipo = s.desc.replace("Carwash:", "").trim();
                const preset = carwashPresets.find(p => p.tipo.toLowerCase().trim() === presetTipo.toLowerCase().trim());
                
                return {
                  id: Date.now() + idx,
                  tallerOrderId: o.id,
                  cliente: o.cliente,
                  telefono: o.telefono || "",
                  vehiculo: {
                    placa: o.placa || "",
                    marca: o.marca || "",
                    linea: o.linea || "",
                    color: o.color || ""
                  },
                  tipo: presetTipo,
                  precio: s.price || 0,
                  precioBase: s.price || 0,
                  trabajoAdicionalNombre: "",
                  trabajoAdicionalPrecio: 0,
                  comision: preset && preset.comision !== undefined ? parseFloat(preset.comision) : 5.0,
                  lavadores: [],
                  estado: "En proceso",
                  fecha: new Date().toISOString()
                };
              });
              setCarwash([...newWashes, ...(carwash || [])]);
            } else {
              const nuevoLavadoTaller = {
                id: Date.now(),
                tallerOrderId: o.id,
                cliente: o.cliente,
                telefono: o.telefono || "",
                vehiculo: {
                  placa: o.placa || "",
                  marca: o.marca || "",
                  linea: o.linea || "",
                  color: o.color || ""
                },
                tipo: "Lavado de Taller",
                precio: 0,
                precioBase: 0,
                trabajoAdicionalNombre: "",
                trabajoAdicionalPrecio: 0,
                comision: 5.0, // Fixed Q5 commission for workshop washes
                lavadores: [],
                lavador: "Sin asignar",
                creadoPor: o.creadoPor || "",
                estado: "En proceso",
                fecha: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              };
              setCarwash([nuevoLavadoTaller, ...(carwash || [])]);
            }
          }
        }

        // If moving out of washing to Listo para entrega or Entregado, mark linked carwash as Entregado
        if (nuevoEstado === "Listo para entrega" || nuevoEstado === "Entregado") {
          if (typeof setCarwash === "function") {
            setCarwash(prevCw => (prevCw || []).map(c => 
              String(c.tallerOrderId) === String(o.id)
                ? { ...c, estado: "Entregado", updatedAt: new Date().toISOString() }
                : c
            ));
          }
        }

        return { ...o, estado: nuevoEstado, total: nuevoTotal, comision: nuevaComision, updatedAt: new Date().toISOString() };
      }
      return o;
    });

    if (!cancelado) {
      setOrdenes(nuevasOrdenes);
    }
  };

  const handleCheckoutSubmit = (e) => {
    e.preventDefault();
    if (!checkoutOrder) return;
    
    // Calculate remaining balance after anticipos
    const orderAnticiposTotal = getOrderTotalAnticipos(checkoutOrder);
    const amountToCollect = Math.max(0, (checkoutOrder.total || 0) - orderAnticiposTotal);

    let totalPaid = 0;
    const paymentMethodsSelected = selectedPaymentMethods;
    const breakdown = { efectivo: 0, transferencia: 0, cheque: 0, tarjeta: 0, credito: 0, anticiposPrevios: orderAnticiposTotal };

    if (amountToCollect > 0) {
      if (paymentMethodsSelected.length === 0) {
        alert("Por favor selecciona al menos un método de pago para liquidar el saldo pendiente.");
        return;
      }
      
      if (paymentMethodsSelected.length === 1) {
        // Takes 100% of remaining balance
        const method = paymentMethodsSelected[0];
        breakdown[method] = amountToCollect;
        totalPaid = amountToCollect;
      } else {
        // Sum amounts
        let invalidAmount = false;
        paymentMethodsSelected.forEach(method => {
          const amt = parseFloat(checkoutPayments[method] || 0);
          if (isNaN(amt) || amt < 0) {
            invalidAmount = true;
          }
          breakdown[method] = amt;
          totalPaid += amt;
        });
        if (invalidAmount) {
          alert("Ingresa montos válidos mayores a 0 en los métodos seleccionados.");
          return;
        }
        if (Math.abs(totalPaid - amountToCollect) > 0.01) {
          alert(`La suma de los pagos (${formatMoney(totalPaid)}) debe ser igual al saldo a cobrar (${formatMoney(amountToCollect)}).`);
          return;
        }
      }
    } else {
      // 100% covered by anticipos
      totalPaid = 0;
    }
    
    // Register Account Receivable if credit > 0
    const creditAmount = breakdown.credito;
    if (creditAmount > 0) {
      if (cuentasPorCobrar && setCuentasPorCobrar) {
        const newCuenta = {
          id: Date.now(),
          cliente: checkoutOrder.cliente,
          telefono: checkoutOrder.telefono || "",
          nit: checkoutNit.trim() || "C/F",
          concepto: `Taller Orden #${checkoutOrder.id} - ${formatVehicleText(checkoutOrder.vehiculo)}`,
          origen: { modulo: "taller", id: checkoutOrder.id },
          total: creditAmount,
          saldo: creditAmount,
          fecha: new Date().toISOString(),
          estado: "Pendiente",
          pagos: []
        };
        setCuentasPorCobrar([newCuenta, ...cuentasPorCobrar]);
      }
    }
    
    // Complete checkout & update order
    const updatedOrders = ordenes.map(o => {
      if (o.id === checkoutOrder.id) {
        // Sync carwash
        setCarwash((prevCarwash) => 
          (prevCarwash || []).map(c => String(c.tallerOrderId) === String(o.id) ? { 
            ...c, 
            estado: "Entregado",
            fecha: c.fecha || new Date().toISOString(),
            formaPago: breakdown,
            formaPagoDesc: paymentMethodsSelected.map(m => `${m.toUpperCase()} (Q${formatNumero(breakdown[m])})`).join(", "),
            cajero: usuarioActual?.user || "Admin"
          } : c)
        );

        // Deduct inventory
        if (o.presupuesto && o.presupuesto.parts && o.presupuesto.parts.length > 0) {
          // 1. Deduct Accessories
          setAccesoriosInventory((prevInventory) => {
            const safeInventory = Array.isArray(prevInventory) ? prevInventory : [];
            return safeInventory.map(invItem => {
              const usedPart = o.presupuesto.parts.filter(p => !p.inventarioDescontado).find(p => 
                (p.isAccessory === true && (
                  (p.code && invItem.code && p.code === invItem.code) || 
                  (p.desc || "").toLowerCase().trim() === (invItem.name || "").toLowerCase().trim()
                )) || 
                (p.isAccessory !== false && !workshopInventory.some(wi => wi.code === invItem.code || wi.name === invItem.name) && (
                  (p.code && invItem.code && p.code === invItem.code) || 
                  (p.desc || "").toLowerCase().trim() === (invItem.name || "").toLowerCase().trim()
                ))
              );
              if (usedPart) {
                if (invItem.acquisitionMode === "consignacion" && setCuentasPorPagar) {
                  const qtySold = usedPart.qty;
                  const totalCost = qtySold * (invItem.purchasePrice || 0);
                  if (totalCost > 0) {
                    const nuevaCuenta = {
                      id: Date.now() + Math.random(),
                      proveedor: invItem.proveedor || invItem.brand || "Proveedor de Consignación",
                      concepto: `Consignación - Taller Orden #${o.id} - Venta de accesorio: ${invItem.name} (${qtySold} uds) - Código: ${invItem.code}`,
                      total: totalCost,
                      saldo: totalCost,
                      fecha: new Date().toISOString(),
                      estado: "Pendiente",
                      pagos: []
                    };
                    setCuentasPorPagar(prevCuentas => [nuevaCuenta, ...(prevCuentas || [])]);
                  }
                }
                const newQty = Math.max(0, invItem.quantity - usedPart.qty);
                return { ...invItem, quantity: newQty };
              }
              return invItem;
            });
          });

          // 2. Deduct Workshop Parts
          setWorkshopInventory((prevInventory) => {
            const safeInventory = Array.isArray(prevInventory) ? prevInventory : [];
            return safeInventory.map(invItem => {
              const usedPart = o.presupuesto.parts.filter(p => !p.inventarioDescontado).find(p => 
                p.isAccessory !== true && (
                  (p.code && invItem.code && p.code === invItem.code) || 
                  (p.desc || "").toLowerCase().trim() === (invItem.name || "").toLowerCase().trim()
                )
              );
              if (usedPart) {
                const newQty = Math.max(0, invItem.quantity - usedPart.qty);
                return { ...invItem, quantity: newQty };
              }
              return invItem;
            });
          });
        }
        
        // Compute commission
        const comision = calculateOrderCommission(checkoutOrder);
        
        return {
          ...o,
          estado: "Entregado",
          nit: checkoutNit.trim() || "C/F",
          nombreFacturacion: checkoutNombreFacturacion.trim(),
          formaPago: breakdown,
          formaPagoDesc: (() => {
            const parts = paymentMethodsSelected.map(m => `${m.toUpperCase()} (Q${formatNumero((breakdown[m] || 0))})`);
            if (orderAnticiposTotal > 0) {
              parts.unshift(`ANTICIPOS PREVIOS (Q${formatNumero(orderAnticiposTotal)})`);
            }
            return parts.length > 0 ? parts.join(", ") : "PAGADO CON ANTICIPOS";
          })(),
          comision,
          total: checkoutOrder.total,
          cajero: usuarioActual.user,
          cajeroComisionApplies: checkoutOrder.cajeroComisionApplies === true,
          fecha: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
      }
      return o;
    });
    
    setOrdenes(updatedOrders);

    // Nombre de facturación: solo se guarda en la ficha del cliente cuando se llenó la casilla
    const nombreFactCheckout = (checkoutNombreFacturacion || "").trim();
    const telCheckout = (checkoutOrder.telefono || "").trim();
    if (nombreFactCheckout && telCheckout && typeof setClientes === "function") {
      setClientes(prev => {
        const safePrev = Array.isArray(prev) ? prev : [];
        if (!safePrev.some(c => c.telefono === telCheckout)) return safePrev;
        const updated = safePrev.map(c => c.telefono === telCheckout
          ? { ...c, nombreFacturacion: nombreFactCheckout, updatedAt: new Date().toISOString() }
          : c);
        setTenantLocalStorage("clientes", updated, tenantId);
        return updated;
      });
    }

    // Award loyalty points upon billing and completion
    if (typeof addPuntosLealtad === "function" && checkoutOrder) {
      const laborMonto = checkoutOrder.presupuesto?.labor?.reduce((sum, item) => sum + Number(item.price || 0), 0) || checkoutOrder.total;
      addPuntosLealtad(checkoutOrder.telefono || checkoutOrder.cliente, checkoutOrder.cliente, checkoutOrder.total, "taller", laborMonto);
    }

    setCheckoutOrder(null);
    alert("Orden finalizada y cobrada con éxito.");
  };

  const asignarMecanico = (id, name) => {
    setOrdenes(
      ordenes.map((o) => {
        if (o.id === id) {
          return { ...o, mecanico: name, updatedAt: new Date().toISOString() };
        }
        return o;
      })
    );
  };

  // Detailed Budget Modal Operations
  const addLaborItem = () => {
    if (!inputLaborDesc.trim()) return;
    const price = inputLaborPrice.trim() !== "" ? parseFloat(inputLaborPrice) : 0;
    if (isNaN(price) || price < 0) {
      alert("El precio debe ser un número válido");
      return;
    }
    setCurrentBudget((prev) => ({
      ...prev,
      labor: [...(prev.labor || []), { desc: inputLaborDesc.trim(), price, comisiona: true }]
    }));
    setInputLaborDesc("");
    setInputLaborPrice("");
  };

  const addPartItem = () => {
    if (!inputPartDesc.trim() || !inputPartQty) return;
    const qty = parseInt(inputPartQty);
    if (isNaN(qty) || qty <= 0) {
      alert("La cantidad debe ser mayor a 0");
      return;
    }

    const purchase = inputPartPurchasePrice.trim() !== "" ? parseFloat(inputPartPurchasePrice) : 0;
    const sale = inputPartSalePrice.trim() !== "" ? parseFloat(inputPartSalePrice) : 0;

    if (inputPartSalePrice && (isNaN(sale) || sale < 0)) {
      alert("El precio de venta debe ser un número válido");
      return;
    }
    if (inputPartPurchasePrice && (isNaN(purchase) || purchase < 0)) {
      alert("El precio de compra debe ser un número válido");
      return;
    }

    const matchingInv = [
      ...(workshopInventory || []).map(item => ({ ...item, isAccessory: false })),
      ...(accesoriosInventory || []).map(item => ({ ...item, isAccessory: true }))
    ].find(item => (item.name || "").toLowerCase().trim() === (inputPartDesc || "").trim().toLowerCase());
    const code = matchingInv ? matchingInv.code : "";
    const brand = matchingInv ? matchingInv.brand : "";
    const presentation = matchingInv ? matchingInv.presentation : "";
    const isAccessory = matchingInv ? matchingInv.isAccessory : false;

    setCurrentBudget((prev) => ({
      ...prev,
      parts: [
        ...(prev.parts || []),
        {
          desc: inputPartDesc.trim(),
          qty,
          purchasePrice: purchase,
          salePrice: sale,
          price: sale, // retrocompatibility for display / older code
          code: code,
          brand: brand,
          presentation: presentation,
          isAccessory: isAccessory
        }
      ]
    }));
    setInputPartDesc("");
    setInputPartQty("1");
    setInputPartPurchasePrice("");
    setInputPartSalePrice("");
  };

  const addInsumoItem = () => {
    if (!inputInsumoDesc.trim() || !inputInsumoQty) return;
    const qty = parseInt(inputInsumoQty);
    if (isNaN(qty) || qty <= 0) {
      alert("La cantidad debe ser mayor a 0");
      return;
    }
    const purchase = inputInsumoPurchasePrice.trim() !== "" ? parseFloat(inputInsumoPurchasePrice) : 0;
    const sale = inputInsumoSalePrice.trim() !== "" ? parseFloat(inputInsumoSalePrice) : 0;

    setCurrentBudget((prev) => ({
      ...prev,
      insumos: [
        ...(prev.insumos || []),
        { desc: inputInsumoDesc.trim(), qty, purchasePrice: purchase, salePrice: sale }
      ]
    }));
    setInputInsumoDesc("");
    setInputInsumoQty("1");
    setInputInsumoPurchasePrice("");
    setInputInsumoSalePrice("");
  };

  const addToolItem = () => {
    if (!inputToolDesc.trim() || !inputToolQty) return;
    const qty = parseInt(inputToolQty);
    if (isNaN(qty) || qty <= 0) {
      alert("La cantidad debe ser mayor a 0");
      return;
    }
    const price = inputToolPrice.trim() !== "" ? parseFloat(inputToolPrice) : 0;

    setCurrentBudget((prev) => ({
      ...prev,
      tools: [
        ...(prev.tools || []),
        { desc: inputToolDesc.trim(), qty, price }
      ]
    }));
    setInputToolDesc("");
    setInputToolQty("1");
    setInputToolPrice("");
  };

  const addServiceItem = () => {
    if (!inputServiceDesc.trim()) return;
    const purchasePrice = inputServicePurchasePrice.trim() !== "" ? parseFloat(inputServicePurchasePrice) : 0;
    const price = inputServicePrice.trim() !== "" ? parseFloat(inputServicePrice) : 0;
    if (isNaN(purchasePrice) || purchasePrice < 0) return;
    if (isNaN(price) || price < 0) return;
    setCurrentBudget((prev) => ({
      ...prev,
      services: [...(prev.services || []), { desc: inputServiceDesc.trim(), purchasePrice, price, proveedor: inputServiceProveedor.trim() }]
    }));
    setInputServiceDesc("");
    setInputServicePurchasePrice("");
    setInputServicePrice("");
    setInputServiceProveedor("");
  };

  const deleteLaborItem = (idx) => {
    setCurrentBudget((prev) => ({
      ...prev,
      labor: (prev.labor || []).filter((_, i) => i !== idx)
    }));
  };

  const deletePartItem = (idx) => {
    setCurrentBudget((prev) => ({
      ...prev,
      parts: (prev.parts || []).filter((_, i) => i !== idx)
    }));
  };

  const deleteInsumoItem = (idx) => {
    setCurrentBudget((prev) => ({
      ...prev,
      insumos: (prev.insumos || []).filter((_, i) => i !== idx)
    }));
  };

  const deleteToolItem = (idx) => {
    setCurrentBudget((prev) => ({
      ...prev,
      tools: (prev.tools || []).filter((_, i) => i !== idx)
    }));
  };

  const deleteServiceItem = (idx) => {
    setCurrentBudget((prev) => ({
      ...prev,
      services: (prev.services || []).filter((_, i) => i !== idx)
    }));
  };

  // ✅ Casilla de comisión por línea de mano de obra (activada por defecto)
  const toggleLaborComisiona = (idx) => {
    setCurrentBudget((prev) => ({
      ...prev,
      labor: (prev.labor || []).map((item, i) => i === idx ? { ...item, comisiona: !laborComisiona(item) } : item)
    }));
  };

  // Edición en línea de campos de un trabajo externo (proveedor / costo)
  const updateServiceField = (idx, field, value) => {
    setCurrentBudget((prev) => ({
      ...prev,
      services: (prev.services || []).map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, [field]: value };
        if (field === "purchasePrice" && (parseFloat(value) || 0) > 0) next.sinCosto = false;
        return next;
      })
    }));
  };

  const guardarPresupuesto = () => {
    if (!budgetModalOrder) return;
    const rawVal = parseFloat(inputDiscount) || 0;
    
    const totalLabor = ((currentBudget.labor || []).reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0));
    const totalParts = ((currentBudget.parts || []).reduce((sum, item) => sum + (item.qty * (parseFloat(item.salePrice) || 0)), 0));
    const totalInsumos = ((currentBudget.insumos || []).reduce((sum, item) => sum + (item.qty * (parseFloat(item.salePrice) || 0)), 0));
    const totalTools = ((currentBudget.tools || []).reduce((sum, item) => sum + (item.qty * (parseFloat(item.price) || 0)), 0));
    const totalServices = ((currentBudget.services || []).reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0));
    const subTotal = totalLabor + totalParts + totalInsumos + totalTools + totalServices;

    let discountAmount = 0;
    let discountPct = 0;
    let discountFixed = 0;

    if (discountType === "fixed") {
      discountFixed = rawVal;
      discountAmount = Math.min(subTotal, rawVal);
      discountPct = subTotal > 0 ? (discountAmount / subTotal) * 100 : 0;
    } else {
      discountPct = rawVal;
      discountAmount = subTotal * (discountPct / 100);
      discountFixed = 0;
    }

    const updatedBudget = {
      ...currentBudget,
      discount: discountPct,
      discountType: discountType,
      discountFixed: discountFixed
    };

    const granTotal = Math.max(0, subTotal - discountAmount);

    setOrdenes(
      ordenes.map((o) => {
        if (o.id === budgetModalOrder.id) {
          return {
            ...o,
            presupuesto: updatedBudget,
            fotosDiagnostico: diagnosticPhotos,
            cajeroComisionApplies: budgetCajeroComisionApplies,
            notasPresupuesto: budgetNotas,
            total: granTotal,
            comision: calculateOrderCommission({ ...o, presupuesto: updatedBudget, total: granTotal }),
            diagnosticoAutorizado: o.diagnosticoAutorizado !== undefined ? o.diagnosticoAutorizado : false,
            updatedAt: new Date().toISOString()
          };
        }
        return o;
      })
    );

    setBudgetModalOrder(null);
    setDiagnosticPhotos([]);
  };

  // 💸 Registra un pago / anticipo / crédito al proveedor de un repuesto o servicio externo
  // - Pago o anticipo: se guarda en el concepto y como salida de dinero en Compras (marcado
  //   costoDeOrden para que el Estado de Resultados no reste dos veces el costo de la orden).
  // - Crédito: se crea una cuenta por pagar al proveedor enlazada a la orden.
  const registrarPagoProveedor = (datos) => {
    const t = pagoProveedorTarget;
    if (!t || !budgetModalOrder || !datos) return;
    const ordenGuardada = (ordenes || []).find(o => String(o.id) === String(budgetModalOrder.id));
    const itemDraft = (currentBudget[t.seccion] || [])[t.idx];
    const itemGuardado = ordenGuardada?.presupuesto?.[t.seccion]?.[t.idx];
    if (!itemDraft || !itemGuardado || String(itemGuardado.desc || "").trim() !== String(itemDraft.desc || "").trim()) {
      alert("Primero presiona \"Guardar Presupuesto\" para guardar este concepto y luego registra el pago al proveedor.");
      return;
    }
    const ahora = new Date().toISOString();
    const d = new Date();
    const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const registradoPor = usuarioActual?.user || "";
    const etiqueta = t.seccion === "parts" ? "repuesto" : "servicio externo";
    const placa = ordenGuardada.placa || "";
    const conceptoBase = `${itemDraft.desc} — Taller Orden #${ordenGuardada.id}${placa ? ` (Placa ${placa})` : ""}`;
    const pagoId = `pprov_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const cambios = { proveedor: datos.proveedor };

    if (datos.tipo === "credito") {
      if (typeof setCuentasPorPagar !== "function") { alert("No se pudo registrar la cuenta por pagar."); return; }
      const cuentaId = Date.now();
      setCuentasPorPagar(prev => [{
        id: cuentaId,
        proveedor: datos.proveedor,
        concepto: `Crédito por ${etiqueta}: ${conceptoBase}`,
        total: datos.monto,
        saldo: datos.monto,
        fecha: ahora,
        estado: "Pendiente",
        pagos: [],
        origen: { modulo: "taller", id: ordenGuardada.id },
        ...(datos.nota ? { nota: datos.nota } : {})
      }, ...(Array.isArray(prev) ? prev : [])]);
      cambios.creditosProveedor = [...(Array.isArray(itemGuardado.creditosProveedor) ? itemGuardado.creditosProveedor : []), {
        id: pagoId, cuentaId, monto: datos.monto, fecha: ahora, registradoPor, nota: datos.nota
      }];
    } else {
      if (typeof setCompras !== "function") { alert("No se pudo registrar la salida de dinero."); return; }
      const compraId = Date.now();
      setCompras(prev => [{
        id: compraId,
        fecha: hoy,
        concepto: `${datos.tipo === "anticipo" ? "Anticipo" : "Pago"} a proveedor por ${etiqueta}: ${conceptoBase}`,
        proveedor: datos.proveedor,
        total: datos.monto,
        modulo: "taller",
        tipoGasto: t.seccion === "parts" ? "insumo" : "gasto",
        formaPago: datos.metodo,
        cargarInventario: false,
        detallesInventario: null,
        fotos: [],
        registradoPor,
        categoria: "Costo de órdenes de taller",
        costoDeOrden: true,
        origen: { modulo: "taller", id: ordenGuardada.id },
        ...(datos.nota ? { nota: datos.nota } : {})
      }, ...(Array.isArray(prev) ? prev : [])]);
      cambios.pagos = [...(Array.isArray(itemGuardado.pagos) ? itemGuardado.pagos : []), {
        id: pagoId,
        tipo: datos.tipo,
        monto: datos.monto,
        metodo: datos.metodo,
        nota: datos.nota,
        fecha: ahora,
        registradoPor,
        proveedor: datos.proveedor,
        compraId
      }];
    }

    setOrdenes(prev => (Array.isArray(prev) ? prev : []).map(o => {
      if (String(o.id) !== String(ordenGuardada.id) || !o.presupuesto) return o;
      const listaSec = [...(o.presupuesto[t.seccion] || [])];
      if (!listaSec[t.idx]) return o;
      listaSec[t.idx] = { ...listaSec[t.idx], ...cambios };
      return { ...o, presupuesto: { ...o.presupuesto, [t.seccion]: listaSec }, updatedAt: ahora };
    }));
    setCurrentBudget(prev => {
      const listaSec = [...((prev && prev[t.seccion]) || [])];
      if (listaSec[t.idx]) listaSec[t.idx] = { ...listaSec[t.idx], ...cambios };
      return { ...prev, [t.seccion]: listaSec };
    });
    setPagoProveedorTarget(null);
    alert(datos.tipo === "credito"
      ? `📋 Cuenta por pagar a ${datos.proveedor} por ${formatMoney(datos.monto)} registrada.`
      : `✅ ${datos.tipo === "anticipo" ? "Anticipo" : "Pago"} de ${formatMoney(datos.monto)} a ${datos.proveedor} registrado en Compras y Gastos.`);
  };

  const handleQuickDescChange = (val) => {
    setQuickDesc(val);
    if (!val.trim() || quickType === "service") {
      setQuickSuggestions([]);
      setQuickShowSuggestions(false);
      return;
    }
    const matches = [
      ...(workshopInventory || []).map(item => ({ ...item, isAccessory: false })),
      ...(accesoriosInventory || []).map(item => ({ ...item, isAccessory: true }))
    ].filter(item => 
      (item.name || "").toLowerCase().includes(val.toLowerCase()) ||
      (item.code || "").toLowerCase().includes(val.toLowerCase())
    );
    setQuickSuggestions(matches.slice(0, 5));
    setQuickShowSuggestions(true);
  };

  const selectQuickSuggestion = (item) => {
    setQuickDesc(item.name || "");
    setQuickCost(item.costPrice?.toString() || "");
    setQuickPrice(item.salePrice?.toString() || "");
    setQuickShowSuggestions(false);
  };

  const handleQuickAddSubmit = (e) => {
    e.preventDefault();
    if (!quickDesc.trim()) {
      alert("La descripción es obligatoria.");
      return;
    }
    const qty = quickType === "service" ? 1 : parseInt(quickQty);
    if (isNaN(qty) || qty <= 0) {
      alert("La cantidad debe ser un número entero mayor a 0.");
      return;
    }
    const cost = parseFloat(quickCost) || 0;
    const price = parseFloat(quickPrice) || 0;
    if (price < 0 || cost < 0) {
      alert("Los precios no pueden ser negativos.");
      return;
    }

    const orderToUpdate = ordenes.find(o => o.id === quickAddOrder.id);
    if (!orderToUpdate) return;

    const currentBud = orderToUpdate.presupuesto || { labor: [], parts: [], services: [], discount: 0, insumos: [], tools: [] };
    const updatedParts = [...(currentBud.parts || [])];
    const updatedInsumos = [...(currentBud.insumos || [])];
    const updatedServices = [...(currentBud.services || [])];

    if (quickType === "part") {
      const matchingInv = [
        ...(workshopInventory || []).map(item => ({ ...item, isAccessory: false })),
        ...(accesoriosInventory || []).map(item => ({ ...item, isAccessory: true }))
      ].find(item => (item.name || "").toLowerCase().trim() === quickDesc.trim().toLowerCase());
      const code = matchingInv ? matchingInv.code : "";
      const brand = matchingInv ? matchingInv.brand : "";
      const presentation = matchingInv ? matchingInv.presentation : "";
      const isAccessory = matchingInv ? matchingInv.isAccessory : false;
      updatedParts.push({
        desc: quickDesc.trim(),
        qty,
        purchasePrice: cost,
        salePrice: price,
        price,
        code,
        brand,
        presentation,
        isAccessory
      });
    } else if (quickType === "insumo") {
      updatedInsumos.push({
        desc: quickDesc.trim(),
        qty,
        purchasePrice: cost,
        salePrice: price
      });
    } else {
      updatedServices.push({
        desc: quickDesc.trim(),
        purchasePrice: cost,
        price,
        proveedor: quickProveedor.trim()
      });
    }

    const nextBudget = {
      ...currentBud,
      parts: updatedParts,
      insumos: updatedInsumos,
      services: updatedServices
    };

    const discountPct = parseFloat(nextBudget.discount) || 0;
    const totalLabor = (nextBudget.labor || []).reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0);
    const totalParts = (nextBudget.parts || []).reduce((sum, item) => sum + (item.qty * (parseFloat(item.salePrice) || 0)), 0);
    const totalInsumos = (nextBudget.insumos || []).reduce((sum, item) => sum + (item.qty * (parseFloat(item.salePrice) || 0)), 0);
    const totalTools = (nextBudget.tools || []).reduce((sum, item) => sum + (item.qty * (parseFloat(item.price) || 0)), 0);
    const totalServices = (nextBudget.services || []).reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0);
    const subTotal = totalLabor + totalParts + totalInsumos + totalTools + totalServices;
    const discountAmount = subTotal * (discountPct / 100);
    const granTotal = subTotal - discountAmount;

    setOrdenes(
      ordenes.map(o => {
        if (o.id === quickAddOrder.id) {
          return {
            ...o,
            presupuesto: nextBudget,
            total: granTotal,
            comision: calculateOrderCommission({ ...o, presupuesto: nextBudget, total: granTotal }),
            updatedAt: new Date().toISOString()
          };
        }
        return o;
      })
    );

    setQuickAddOrder(null);
    setQuickDesc("");
    setQuickQty("1");
    setQuickCost("");
    setQuickProveedor("");
    setQuickPrice("");
    setQuickSuggestions([]);
    setQuickShowSuggestions(false);
    alert("Elemento cargado inmediatamente.");
  };

  const avanzarOrden = (id) => {
    const orden = ordenes.find((o) => o.id === id);
    if (!orden) return;
    // 🧭 Usa los pasos configurados por el administrador (Configuración → Pasos de órdenes)
    const siguienteEstado = getSiguientePaso(workshopBranding, "taller", orden.estado);
    if (siguienteEstado) {
      cambiarEstado(id, siguienteEstado);
    }
  };

  // Etiqueta del botón de avance según el siguiente paso configurado
  const getEtiquetaAvance = (estado) => {
    if (estado === "Listo para entrega") return getButtonLabel(estado);
    const siguiente = getSiguientePaso(workshopBranding, "taller", estado);
    const defectoIdx = TALLER_STATUSES.indexOf(estado);
    const siguienteDefecto = defectoIdx !== -1 ? TALLER_STATUSES[defectoIdx + 1] : null;
    if (siguiente && siguiente === siguienteDefecto) return getButtonLabel(estado);
    if (siguiente === "Listo para entrega") return "Marcar Listo para Entrega";
    return siguiente ? `Pasar a: ${siguiente}` : "Siguiente";
  };

  const handleWhatsAppRedirect = (phoneFormatted, text) => {
    const cleanNumber = phoneFormatted.replace(/\D/g, "");
    
    // Alerta de diagnóstico para verificar el número exacto procesado
    alert("Abriendo WhatsApp para el número de teléfono: " + cleanNumber);
    
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    if (isMobile) {
      // Use wa.me universal link on mobile via location.href to ensure proper OS redirection
      window.location.href = `https://wa.me/${cleanNumber}?text=${encodeURIComponent(text)}`;
    } else {
      // Direct Web WhatsApp redirect on desktop
      const webUrl = `https://web.whatsapp.com/send?phone=${cleanNumber}&text=${encodeURIComponent(text)}`;
      const newWindow = window.open(webUrl, "_blank");
      // Fallback in case web.whatsapp.com gets blocked or fails to open
      if (!newWindow || newWindow.closed || typeof newWindow.closed === "undefined") {
        const fallbackUrl = `https://api.whatsapp.com/send?phone=${cleanNumber}&text=${encodeURIComponent(text)}`;
        window.open(fallbackUrl, "_blank");
      }
    }
  };

  const exportarPresupuestoImagen = async (o, share = false) => {
    // Helper to load images asynchronously
    const loadImages = async (sources) => {
      return Promise.all(sources.map(srcObj => {
        const src = typeof srcObj === "string" ? srcObj : srcObj.base64;
        return new Promise((resolve) => {
          const img = new Image();
          img.src = src;
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
        });
      }));
    };

    // Helper for proportional drawing (contain fit)
    const drawImageProportional = (c2d, img, x, y, width, height) => {
      const imgWidth = img.naturalWidth || img.width;
      const imgHeight = img.naturalHeight || img.height;
      const r = Math.min(width / imgWidth, height / imgHeight);
      const nw = imgWidth * r;
      const nh = imgHeight * r;
      const cx = x + (width - nw) / 2;
      const cy = y + (height - nh) / 2;
      
      c2d.fillStyle = "#f3f4f6";
      c2d.fillRect(x, y, width, height);
      c2d.drawImage(img, cx, cy, nw, nh);
    };

    // Helper to wrap text
    const wrapText = (context, text, maxWidth) => {
      const words = text.split(" ");
      let line = "";
      const lines = [];
      for (let n = 0; n < words.length; n++) {
        let testLine = line + words[n] + " ";
        let testWidth = context.measureText(testLine).width;
        if (testWidth > maxWidth && n > 0) {
          lines.push(line.trim());
          line = words[n] + " ";
        } else {
          line = testLine;
        }
      }
      lines.push(line.trim());
      return lines;
    };

    const diagPhotos = o.fotosDiagnostico || [];
    const loadedImages = await loadImages(diagPhotos);
    const loadedCount = loadedImages.filter(img => img !== null).length;
    const hasPhotos = loadedCount > 0;

    // Compile flat list of all items (Ordered: 1. Mano de Obra & Servicios arriba, 2. Repuestos & Insumos abajo)
    const allItems = [];
    
    // 1. Labor (Mano de obra)
    if (o.presupuesto && o.presupuesto.labor) {
      o.presupuesto.labor.forEach(item => {
        const rawDesc = item.desc || "Mano de obra";
        const descText = rawDesc.toLowerCase().includes("mano de obra") ? rawDesc : `${rawDesc} (Mano de obra)`;
        allItems.push({
          type: "labor",
          qty: 1,
          desc: descText,
          unitPrice: parseFloat(item.price) || 0,
          totalPrice: parseFloat(item.price) || 0
        });
      });
    }
    
    // 2. Services (Servicios de Taller / Carwash)
    if (o.presupuesto && o.presupuesto.services) {
      o.presupuesto.services.forEach(item => {
        allItems.push({
          type: "labor",
          qty: 1,
          desc: item.desc || "Servicio",
          unitPrice: parseFloat(item.price) || 0,
          totalPrice: parseFloat(item.price) || 0
        });
      });
    }

    // 3. Parts (Repuestos)
    if (o.presupuesto && o.presupuesto.parts) {
      o.presupuesto.parts.forEach(item => {
        let itemDesc = item.desc || "Repuesto";
        if (item.brand) itemDesc += ` (${item.brand})`;
        if (item.presentation) itemDesc += ` - ${item.presentation}`;
        allItems.push({
          type: "part",
          qty: parseFloat(item.qty) || 1,
          desc: itemDesc,
          unitPrice: parseFloat(item.salePrice) || parseFloat(item.price) || 0,
          totalPrice: (parseFloat(item.qty) || 1) * (parseFloat(item.salePrice) || parseFloat(item.price) || 0)
        });
      });
    }

    // 4. Insumos (Materiales / Insumos)
    if (o.presupuesto && o.presupuesto.insumos) {
      o.presupuesto.insumos.forEach(item => {
        allItems.push({
          type: "part",
          qty: parseFloat(item.qty) || 1,
          desc: `${item.desc || "Insumo"} (Insumo)`,
          unitPrice: parseFloat(item.salePrice) || parseFloat(item.price) || 0,
          totalPrice: (parseFloat(item.qty) || 1) * (parseFloat(item.salePrice) || parseFloat(item.price) || 0)
        });
      });
    }

    // 5. Tools (Herramientas Especiales)
    if (o.presupuesto && o.presupuesto.tools) {
      o.presupuesto.tools.forEach(item => {
        allItems.push({
          type: "part",
          qty: parseFloat(item.qty) || 1,
          desc: `${item.desc || "Herramienta"} (Herramienta Especial)`,
          unitPrice: parseFloat(item.price) || 0,
          totalPrice: (parseFloat(item.qty) || 1) * (parseFloat(item.price) || 0)
        });
      });
    }

    const discountType = o.presupuesto?.discountType || "percent";
    const discountPct = parseFloat(o.presupuesto?.discount) || 0;
    const discountFixed = parseFloat(o.presupuesto?.discountFixed) || 0;
    const subTotal = allItems.reduce((sum, item) => sum + item.totalPrice, 0);
    
    let discountAmount = 0;
    let discountDesc = "";

    if (discountType === "fixed" && discountFixed > 0) {
      discountAmount = Math.min(subTotal, discountFixed);
      discountDesc = `Descuento Especial (-Q${formatNumero(discountAmount)})`;
    } else if (discountPct > 0) {
      discountAmount = subTotal * (discountPct / 100);
      discountDesc = `Descuento ${discountPct}%`;
    }

    if (discountAmount > 0) {
      allItems.push({
        type: "discount",
        qty: 1,
        desc: discountDesc,
        unitPrice: 0,
        totalPrice: -discountAmount,
        isDiscount: true
      });
    }

    // Measure multiline descriptions to determine exact dynamic height per row
    const tempCanvas = document.createElement("canvas");
    const tempCtx = tempCanvas.getContext("2d");
    tempCtx.font = "13px 'Plus Jakarta Sans', sans-serif";

    const processedItems = allItems.map(item => {
      const descLines = wrapText(tempCtx, item.desc, 355);
      const dynamicRowH = Math.max(35, descLines.length * 18 + 14);
      return { ...item, descLines, dynamicRowH };
    });

    const totalTableHeight = processedItems.reduce((sum, item) => sum + item.dynamicRowH, 0);

    // 📝 Notas personalizadas del presupuesto (aclaraciones específicas, se imprimen al final)
    tempCtx.font = "13px 'Plus Jakarta Sans', sans-serif";
    const notasPersonalizadasLineas = String(o.notasPresupuesto || "")
      .split(/\r?\n/)
      .map(t => t.trim())
      .filter(Boolean)
      .reduce((acc, parrafo) => acc.concat(wrapText(tempCtx, parrafo, 670)), []);
    const notasExtra = notasPersonalizadasLineas.length > 0 ? 62 + notasPersonalizadasLineas.length * 19 : 0;

    // Set canvas dimensions dynamically based on total table height
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    const tableHeaderY = 515;
    const tableEnd = tableHeaderY + 30 + totalTableHeight;
    const finPagina1 = tableEnd + 390 + notasExtra;
    
    const page2Height = hasPhotos ? 325 + (Math.ceil(loadedCount / 2) * 310) : 0;
    canvas.height = finPagina1 + page2Height;
    const ctx = canvas.getContext("2d");
    const brand = getCleanBranding(workshopBranding);
    applyDocumentTheme(ctx, brand); // 🎨 Paleta configurada en toda la hoja
    
    // 1. Draw Background
    ctx.fillStyle = "@fondo";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 2. Draw Header Box
    drawCanvasHeader(ctx, canvas.width, brand);
    
    // 3. Date box centered
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "@secundario";
    ctx.lineWidth = 1;
    
    const drawRoundedRect = (c2d, rx, ry, rw, rh, rad) => {
      c2d.beginPath();
      c2d.moveTo(rx + rad, ry);
      c2d.lineTo(rx + rw - rad, ry);
      c2d.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
      c2d.lineTo(rx + rw, ry + rh - rad);
      c2d.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
      c2d.lineTo(rx + rad, ry + rh);
      c2d.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
      c2d.lineTo(rx, ry + rad);
      c2d.quadraticCurveTo(rx, ry, rx + rad, ry);
      c2d.closePath();
    };

    drawRoundedRect(ctx, 300, 170, 200, 36, 6);
    ctx.fill();
    ctx.stroke();
    
    ctx.fillStyle = "#000000";
    ctx.font = "bold 15px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    
    const getOrderFormattedDate = (order) => {
      if (!order) return new Date().toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const candidate = order.fecha || order.createdAt || order.fechaIngreso || order.updatedAt;
      if (candidate) {
        const d = new Date(candidate);
        if (!isNaN(d.getTime())) {
          return d.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
        }
      }
      if (typeof order.id === "string" && order.id.includes("_")) {
        const parts = order.id.split("_");
        const ts = parseInt(parts[1]);
        if (!isNaN(ts) && ts > 100000000000) {
          const d = new Date(ts);
          if (!isNaN(d.getTime())) {
            return d.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
          }
        }
      }
      if (typeof order.id === "number" || (!isNaN(order.id) && String(order.id).length >= 10)) {
        const d = new Date(Number(order.id));
        if (!isNaN(d.getTime())) {
          return d.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
        }
      }
      return new Date().toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    };

    // Fecha de impresión elegida en el modal; si no viene, se usa la fecha de hoy (fecha de impresión)
    const dateFormatted = formatFechaISOaGT(o._fechaImpresion || fechaLocalHoyISO());
    ctx.fillText(`Fecha:  ${dateFormatted}`, 400, 194);
    ctx.textAlign = "left";
    
    // 4. Budget Title Banner Capsule
    ctx.fillStyle = "#000000";
    drawRoundedRect(ctx, 40, 230, 720, 40, 10);
    ctx.fill();
    
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(55, 250);
    ctx.lineTo(105, 250);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(695, 250);
    ctx.lineTo(745, 250);
    ctx.stroke();
    
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PRESUPUESTO DE REPARACIÓN DE VEHÍCULO", 400, 256);
    ctx.textAlign = "left";
    
    // 5. Metadata section
    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(400, 300);
    ctx.lineTo(400, 470);
    ctx.stroke();
    
    ctx.fillStyle = "#000000";
    ctx.font = "bold 15px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("DATOS DEL CLIENTE", 50, 312);
    ctx.fillText("DETALLES DEL VEHÍCULO", 420, 312);
    
    const drawMetaRow = (c2d, iconType, label, value, startX, startY, lineStartXOffset = 130) => {
      c2d.beginPath();
      c2d.arc(startX + 12, startY + 4, 12, 0, Math.PI * 2);
      c2d.fillStyle = "#f59e0b";
      c2d.fill();
      
      c2d.fillStyle = "#000000";
      c2d.strokeStyle = "#000000";
      c2d.lineWidth = 1.5;
      const cx = startX + 12;
      const cy = startY + 4;
      if (iconType === "user") {
        c2d.beginPath();
        c2d.arc(cx, cy - 3, 3, 0, Math.PI * 2);
        c2d.fill();
        c2d.beginPath();
        c2d.arc(cx, cy + 8, 6, Math.PI, Math.PI * 2);
        c2d.fill();
      } else if (iconType === "phone") {
        c2d.lineWidth = 2.5;
        c2d.lineCap = "round";
        c2d.beginPath();
        c2d.arc(cx - 2, cy + 2, 4, Math.PI * 1.0, Math.PI * 1.6);
        c2d.stroke();
      } else if (iconType === "money") {
        c2d.font = "bold 13px 'Plus Jakarta Sans', sans-serif";
        c2d.textAlign = "center";
        c2d.fillText("$", cx, cy + 4);
        c2d.textAlign = "left";
      } else if (iconType === "car") {
        c2d.fillRect(cx - 6, cy, 12, 4);
        c2d.beginPath();
        c2d.arc(cx - 3, cy + 4, 2, 0, Math.PI * 2);
        c2d.arc(cx + 3, cy + 4, 2, 0, Math.PI * 2);
        c2d.fill();
        c2d.beginPath();
        c2d.moveTo(cx - 4, cy);
        c2d.lineTo(cx - 2, cy - 4);
        c2d.lineTo(cx + 2, cy - 4);
        c2d.lineTo(cx + 4, cy);
        c2d.closePath();
        c2d.stroke();
      } else if (iconType === "calendar") {
        c2d.strokeRect(cx - 5, cy - 4, 10, 8);
        c2d.fillRect(cx - 3, cy - 6, 2, 2);
        c2d.fillRect(cx + 1, cy - 6, 2, 2);
      } else if (iconType === "plate") {
        c2d.strokeRect(cx - 7, cy - 4, 14, 8);
        c2d.font = "bold 6px sans-serif";
        c2d.textAlign = "center";
        c2d.fillText("Q", cx, cy + 2);
        c2d.textAlign = "left";
      } else if (iconType === "speedometer") {
        c2d.beginPath();
        c2d.arc(cx, cy + 3, 7, Math.PI, Math.PI * 2);
        c2d.stroke();
        c2d.beginPath();
        c2d.moveTo(cx, cy + 3);
        c2d.lineTo(cx + 4, cy - 1);
        c2d.stroke();
      }
      
      c2d.fillStyle = "#374151";
      c2d.font = "14px 'Plus Jakarta Sans', sans-serif";
      c2d.fillText(label, startX + 35, startY + 8);
      
      const lineStartX = startX + lineStartXOffset;
      const lineEndX = startX + 330;
      c2d.strokeStyle = "#e5e7eb";
      c2d.lineWidth = 1;
      c2d.beginPath();
      c2d.moveTo(lineStartX, startY + 11);
      c2d.lineTo(lineEndX, startY + 11);
      c2d.stroke();
      
      c2d.fillStyle = "#111827";
      c2d.font = "bold 14px 'Plus Jakarta Sans', sans-serif";
      // Truncate to prevent overlap
      const maxValWidth = lineEndX - lineStartX - 10;
      let displayValue = value;
      if (c2d.measureText(displayValue).width > maxValWidth) {
        while (displayValue.length > 0 && c2d.measureText(displayValue + "...").width > maxValWidth) {
          displayValue = displayValue.slice(0, -1);
        }
        displayValue += "...";
      }
      c2d.fillText(displayValue, lineStartX + 5, startY + 7);
    };

    drawMetaRow(ctx, "user", "Cliente:", o.cliente, 40, 335, 175);
    drawMetaRow(ctx, "phone", "Teléfono:", o.telefono || "S/N", 40, 375, 175);
    drawMetaRow(ctx, "money", "Condición de pago:", "Contado", 40, 415, 175);
    
    const vehName = `${o.marca || ""} ${o.linea || ""}`.trim() || "N/A";
    drawMetaRow(ctx, "car", "Vehículo:", vehName, 410, 335);
    drawMetaRow(ctx, "calendar", "Modelo:", (o.anio || "N/A").toString(), 410, 375);
    drawMetaRow(ctx, "plate", "Placa:", o.placa || "N/A", 410, 415);
    const mileageFormatted = o.kilometraje ? parseInt(o.kilometraje).toLocaleString() : "N/A";
    drawMetaRow(ctx, "speedometer", "Kilometraje:", mileageFormatted, 410, 455);
    
    // 6. Table title and header
    ctx.fillStyle = "#000000";
    ctx.font = "bold 16px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("DETALLES DE LA REPARACIÓN", 40, 500);
    
    ctx.fillStyle = "#000000";
    ctx.fillRect(40, 515, 720, 30);
    
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CANTIDAD", 80, 534);
    ctx.textAlign = "left";
    ctx.fillText("DESCRIPCIÓN", 135, 534);
    ctx.textAlign = "center";
    ctx.fillText("PRECIO UNITARIO", 565, 534);
    ctx.fillText("TOTAL", 695, 534);
    ctx.textAlign = "left";
    
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(120, 515); ctx.lineTo(120, 545);
    ctx.moveTo(500, 515); ctx.lineTo(500, 545);
    ctx.moveTo(630, 515); ctx.lineTo(630, 545);
    ctx.stroke();
    
    // 7. Table rows
    let currentY = 545;
    processedItems.forEach((item, index) => {
      const rowH = item.dynamicRowH;

      // Row background striping
      if (index % 2 === 0) {
        ctx.fillStyle = "#ffffff";
      } else {
        ctx.fillStyle = "#f9fafb";
      }
      ctx.fillRect(40, currentY, 720, rowH);
      
      // Vertical borders
      ctx.strokeStyle = "#e5e7eb";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(40, currentY); ctx.lineTo(40, currentY + rowH);
      ctx.moveTo(120, currentY); ctx.lineTo(120, currentY + rowH);
      ctx.moveTo(500, currentY); ctx.lineTo(500, currentY + rowH);
      ctx.moveTo(630, currentY); ctx.lineTo(630, currentY + rowH);
      ctx.moveTo(760, currentY); ctx.lineTo(760, currentY + rowH);
      ctx.moveTo(40, currentY + rowH); ctx.lineTo(760, currentY + rowH);
      ctx.stroke();
      
      // Values
      ctx.fillStyle = item.isDiscount ? "#ef4444" : "#111827";
      ctx.font = item.isDiscount ? "bold 13px 'Plus Jakarta Sans', sans-serif" : "13px 'Plus Jakarta Sans', sans-serif";
      
      const middleY = currentY + Math.floor(rowH / 2) + 4;

      // Quantity (centered vertically)
      ctx.textAlign = "center";
      ctx.fillText(item.qty.toString(), 80, middleY);
      
      // Multi-line Description
      ctx.textAlign = "left";
      const lines = item.descLines && item.descLines.length > 0 ? item.descLines : [item.desc];
      const startTextY = lines.length === 1 ? middleY : currentY + 18;
      lines.forEach((lineText, lineIdx) => {
        ctx.fillText(lineText, 135, startTextY + (lineIdx * 18));
      });
      
      // Unit Price & Total Price (centered vertically)
      if (item.isDiscount) {
        ctx.textAlign = "center";
        ctx.fillText("-", 565, middleY);
        
        ctx.fillStyle = "#ef4444";
        ctx.textAlign = "left";
        ctx.fillText("-Q", 640, middleY);
        ctx.textAlign = "right";
        ctx.fillText(formatNumero(Math.abs(item.totalPrice)), 750, middleY);
      } else {
        ctx.textAlign = "left";
        ctx.fillText("Q", 515, middleY);
        ctx.textAlign = "right";
        ctx.fillText(formatNumero(item.unitPrice), 620, middleY);
        
        ctx.textAlign = "left";
        ctx.fillText("Q", 640, middleY);
        ctx.textAlign = "right";
        ctx.fillText(formatNumero(item.totalPrice), 750, middleY);
      }
      
      ctx.textAlign = "left";
      currentY += rowH;
    });
    
    // 8. Total Box
    const totalY = currentY + 15;
    ctx.fillStyle = "#000000";
    ctx.fillRect(500, totalY, 130, 40);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TOTAL:", 565, totalY + 25);
    
    ctx.fillStyle = "@totalFondo";
    ctx.fillRect(630, totalY, 130, 40);
    ctx.fillStyle = "@totalTexto";
    ctx.font = "bold 16px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(formatMoney(o.total), 695, totalY + 25);
    ctx.textAlign = "left";
    
    // 9. Technical Notes
    const notesY = totalY + 70;
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 40, notesY, 720, 130, 10);
    ctx.stroke();
    
    // Clipboard Icon Badge
    const bx = 75;
    const by = notesY + 35;
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(bx, by, 16, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx - 6, by - 8, 12, 16);
    ctx.fillRect(bx - 3, by - 10, 6, 2);
    ctx.beginPath();
    ctx.moveTo(bx - 3, by - 2); ctx.lineTo(bx + 3, by - 2);
    ctx.moveTo(bx - 3, by + 2); ctx.lineTo(bx + 3, by + 2);
    ctx.stroke();
    
    ctx.fillStyle = "#000000";
    ctx.font = "bold 14px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("NOTAS TÉCNICAS", 105, notesY + 25);
    
    const bulletPoints = [
      "Precios incluyen mano de obra e IVA.",
      "Repuestos originales o de calidad equivalente.",
      "Cotización válida por 15 días.",
      "El tiempo de reparación puede variar según disponibilidad de repuestos."
    ];
    ctx.font = "12px 'Plus Jakarta Sans', sans-serif";
    ctx.fillStyle = "#374151";
    bulletPoints.forEach((text, i) => {
      ctx.fillText("•  " + text, 105, notesY + 48 + (i * 20));
    });

    // 9b. Notas personalizadas del presupuesto
    if (notasExtra > 0) {
      const nY = notesY + 145;
      const nH = notasExtra - 12;
      ctx.fillStyle = "#fffbeb";
      drawRoundedRect(ctx, 40, nY, 720, nH, 10);
      ctx.fill();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, 40, nY, 720, nH, 10);
      ctx.stroke();
      ctx.fillStyle = "#000000";
      ctx.font = "bold 14px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("NOTAS Y ACLARACIONES", 60, nY + 26);
      ctx.font = "13px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = "#1f2937";
      notasPersonalizadasLineas.forEach((linea, i) => {
        ctx.fillText(linea, 60, nY + 50 + (i * 19));
      });
    }
    
    // 10. Footer Section
    const footerY = notesY + 160 + notasExtra;
    const footerHeight = finPagina1 - footerY;
    ctx.fillStyle = "#0a0c10";
    ctx.fillRect(0, footerY, canvas.width, footerHeight);
    
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, footerY);
    ctx.lineTo(canvas.width, footerY);
    ctx.stroke();
    
    const drawFooterBadge = (c2d, iconType, text, cx, cy) => {
      c2d.fillStyle = "#f59e0b";
      c2d.beginPath();
      c2d.arc(cx, cy, 14, 0, Math.PI * 2);
      c2d.fill();
      
      c2d.strokeStyle = "#000000";
      c2d.fillStyle = "#000000";
      c2d.lineWidth = 1.5;
      if (iconType === "shield") {
        c2d.beginPath();
        c2d.moveTo(cx - 5, cy - 6);
        c2d.lineTo(cx + 5, cy - 6);
        c2d.lineTo(cx + 5, cy);
        c2d.quadraticCurveTo(cx + 5, cy + 6, cx, cy + 9);
        c2d.quadraticCurveTo(cx - 5, cy + 6, cx - 5, cy);
        c2d.closePath();
        c2d.stroke();
      } else if (iconType === "handshake") {
        c2d.beginPath();
        c2d.arc(cx - 3, cy, 3, 0, Math.PI * 2);
        c2d.arc(cx + 3, cy, 3, 0, Math.PI * 2);
        c2d.fill();
      } else if (iconType === "gear") {
        c2d.beginPath();
        c2d.arc(cx, cy, 4, 0, Math.PI * 2);
        c2d.stroke();
        for (let a = 0; a < 360; a += 60) {
          const rad = a * Math.PI / 180;
          c2d.fillRect(cx + Math.cos(rad) * 5 - 1.5, cy + Math.sin(rad) * 5 - 1.5, 3, 3);
        }
      } else if (iconType === "check") {
        c2d.beginPath();
        c2d.moveTo(cx - 4, cy);
        c2d.lineTo(cx - 1, cy + 3);
        c2d.lineTo(cx + 5, cy - 3);
        c2d.stroke();
      }
      
      c2d.fillStyle = "#ffffff";
      c2d.font = "bold 9px 'Plus Jakarta Sans', sans-serif";
      c2d.textAlign = "center";
      const words = text.split(" ");
      if (words.length > 1) {
        c2d.fillText(words.slice(0, Math.ceil(words.length / 2)).join(" "), cx, cy + 28);
        c2d.fillText(words.slice(Math.ceil(words.length / 2)).join(" "), cx, cy + 38);
      } else {
        c2d.fillText(text, cx, cy + 28);
      }
    };
    
    const badgeY = footerY + 35;
    drawFooterBadge(ctx, "shield", "CALIDAD GARANTIZADA", 100, badgeY);
    drawFooterBadge(ctx, "handshake", "EXPERIENCIA Y CONFIANZA", 300, badgeY);
    drawFooterBadge(ctx, "gear", "SERVICIO PROFESIONAL", 500, badgeY);
    drawFooterBadge(ctx, "check", "COMPROMISO CON NUESTROS CLIENTES", 700, badgeY);
    
    ctx.fillStyle = "#f59e0b";
    ctx.font = "bold 24px 'Dancing Script', cursive";
    ctx.textAlign = "center";
    ctx.fillText("¡Gracias por confiar en Los Pits!", 400, footerY + 110);
    ctx.textAlign = "left";
    
    // Draw Page 2 if hasPhotos is true
    if (hasPhotos) {
      const page2Start = finPagina1;
      
      // 1. Visual Page Divider
      ctx.fillStyle = "#f3f4f6";
      ctx.fillRect(0, page2Start, 800, 15);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, page2Start + 7);
      ctx.lineTo(800, page2Start + 7);
      ctx.stroke();

      // 2. Compact Page 2 Header Box
      const p2HeaderY = page2Start + 15;
      ctx.fillStyle = "#0a0c10";
      ctx.fillRect(0, p2HeaderY, 800, 80);
      
      // Slanted divider
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(540, p2HeaderY);
      ctx.lineTo(500, p2HeaderY + 80);
      ctx.stroke();

      // Brand Title
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 26px 'Orbitron', sans-serif";
      ctx.fillText("LOS PITS", 40, p2HeaderY + 48);
      
      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 9px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("ANEXO DE FOTOS DE DIAGNÓSTICO", 40, p2HeaderY + 65);
      
      // Right metadata reference
      ctx.fillStyle = "#ffffff";
      ctx.font = "12px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(`Placa: ${o.placa || "N/A"}`, 560, p2HeaderY + 35);
      
      let clientTrunc = o.cliente || "N/A";
      if (ctx.measureText(`Cliente: ${clientTrunc}`).width > 200) {
        while (ctx.measureText(`Cliente: ${clientTrunc}...`).width > 200 && clientTrunc.length > 0) {
          clientTrunc = clientTrunc.slice(0, -1);
        }
        clientTrunc += "...";
      }
      ctx.fillText(`Cliente: ${clientTrunc}`, 560, p2HeaderY + 55);

      // 3. Draw Photos Grid
      const photosStartY = p2HeaderY + 110;
      let px = 40;
      let py = photosStartY;
      
      loadedImages.forEach((img, index) => {
        if (img) {
          if (index > 0 && index % 2 === 0) {
            px = 40;
            py += 310;
          }
          
          // Photo frame
          ctx.strokeStyle = "#e5e7eb";
          ctx.lineWidth = 1;
          ctx.strokeRect(px, py, 340, 255);
          
          // Proportional drawing
          drawImageProportional(ctx, img, px, py, 340, 255);
          
          // Photo comment
          const photoData = diagPhotos[index];
          const comment = typeof photoData === "object" && photoData ? photoData.comment : "";
          
          ctx.fillStyle = "#1f2937";
          ctx.font = "italic 12px 'Plus Jakarta Sans', sans-serif";
          ctx.textAlign = "left";
          if (comment) {
            const commentLines = wrapText(ctx, comment, 330);
            commentLines.slice(0, 2).forEach((line, lineIdx) => {
              ctx.fillText(line, px + 5, py + 272 + (lineIdx * 14));
            });
          } else {
            ctx.fillText("Sin comentarios", px + 5, py + 272);
          }
          
          px += 380;
        }
      });

      // 4. Page 2 Footer Section
      const p2FooterY = canvas.height - 100;
      ctx.fillStyle = "#0a0c10";
      ctx.fillRect(0, p2FooterY, canvas.width, 100);
      
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, p2FooterY);
      ctx.lineTo(canvas.width, p2FooterY);
      ctx.stroke();
      
      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 18px 'Dancing Script', cursive";
      ctx.textAlign = "center";
      ctx.fillText("¡Gracias por confiar en Los Pits!", 400, p2FooterY + 60);
      ctx.textAlign = "left";
    }

    // Trigger PDF Download
    const dataURL = canvas.toDataURL("image/jpeg", 0.95);
    const pdf = new jsPDF("p", "px", [800, canvas.height]);
    pdf.addImage(dataURL, "JPEG", 0, 0, 800, canvas.height);
    if (share) return pdf;
    pdf.save(`Presupuesto_${o.placa || "auto"}.pdf`);
  };

  const exportarRecepcionImagen = async (o, share = false) => {
    // 1. Load images asynchronously
    const loadImages = async (sources) => {
      return Promise.all(sources.map(src => {
        return new Promise((resolve) => {
          const img = new Image();
          img.src = src;
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
        });
      }));
    };
    
    // Proportional drawing (contain fit)
    const drawImageProportional = (c2d, img, x, y, width, height) => {
      const imgWidth = img.naturalWidth || img.width;
      const imgHeight = img.naturalHeight || img.height;
      const r = Math.min(width / imgWidth, height / imgHeight);
      const nw = imgWidth * r;
      const nh = imgHeight * r;
      const cx = x + (width - nw) / 2;
      const cy = y + (height - nh) / 2;
      
      c2d.fillStyle = "#f3f4f6";
      c2d.fillRect(x, y, width, height);
      c2d.drawImage(img, cx, cy, nw, nh);
    };

    // Helper to wrap text
    const wrapText = (context, text, maxWidth) => {
      const words = text.split(" ");
      let line = "";
      const lines = [];
      for (let n = 0; n < words.length; n++) {
        let testLine = line + words[n] + " ";
        let testWidth = context.measureText(testLine).width;
        if (testWidth > maxWidth && n > 0) {
          lines.push(line.trim());
          line = words[n] + " ";
        } else {
          line = testLine;
        }
      }
      lines.push(line.trim());
      return lines;
    };

    const loadedImages = await loadImages(o.fotos || []);
    
    // Set canvas dimensions
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    
    // Calculate checklist table height
    const checklistCount = defaultChecklistItems.length;
    const rowHeight = 35;

    // Motivo de ingreso dynamic height calculation
    const motString = o.motivoIngreso || o.trabajo || "Sin especificar";
    const dummyCanvas = document.createElement("canvas");
    const dummyCtx = dummyCanvas.getContext("2d");
    dummyCtx.font = "13px 'Plus Jakarta Sans', sans-serif";
    const motifLines = wrapText(dummyCtx, motString, 690);
    const motiveBoxHeight = 35 + (motifLines.length * 18);
    
    // Increased gap from 20 to 40 to prevent bottom line of motives box overlapping the checklist title
    const checklistStart = 495 + motiveBoxHeight + 40;
    const checklistEnd = checklistStart + 30 + (checklistCount * rowHeight);
    
    // Calculate active warning lights height wrapping onto multiple lines if necessary
    const hasWarningLights = o.luces && o.luces.length > 0;
    let lightsHeight = 0;
    if (hasWarningLights) {
      dummyCtx.font = "bold 11px 'Plus Jakarta Sans', sans-serif";
      let lx = 40;
      let lines = 1;
      o.luces.forEach(l => {
        const lDef = warningLightsDef.find(item => item.id === l);
        const lText = lDef ? `${lDef.icon} ${lDef.label}` : l;
        const textWidth = dummyCtx.measureText(lText).width + 16;
        if (lx + textWidth > 760) {
          lx = 40;
          lines++;
        }
        lx += textWidth + 8;
      });
      lightsHeight = 15 + (lines * 32) + 15;
    }
    
    const lightsEnd = hasWarningLights ? (checklistEnd + 30 + lightsHeight) : (checklistEnd + 10);
    
    // Page heights (Page 1 ends with footer badges + signature)
    const page1End = lightsEnd + 180;
    const loadedCount = loadedImages.filter(img => img !== null).length;
    const hasPhotos = loadedCount > 0;
    const page2Height = hasPhotos ? 230 + (Math.ceil(loadedCount / 2) * 285) : 0;
    
    // Canvas total height
    canvas.height = page1End + page2Height;
    
    const ctx = canvas.getContext("2d");
    const brand = getCleanBranding(workshopBranding);
    applyDocumentTheme(ctx, brand); // 🎨 Paleta configurada en toda la hoja
    
    // 1. Draw Background
    ctx.fillStyle = "@fondo";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 2. Draw Header Box
    drawCanvasHeader(ctx, canvas.width, brand);
    
    // 3. Date box centered
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "@secundario";
    ctx.lineWidth = 1;
    
    const drawRoundedRect = (c2d, rx, ry, rw, rh, rad) => {
      c2d.beginPath();
      c2d.moveTo(rx + rad, ry);
      c2d.lineTo(rx + rw - rad, ry);
      c2d.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
      c2d.lineTo(rx + rw, ry + rh - rad);
      c2d.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
      c2d.lineTo(rx + rad, ry + rh);
      c2d.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
      c2d.lineTo(rx, ry + rad);
      c2d.quadraticCurveTo(rx, ry, rx + rad, ry);
      c2d.closePath();
    };

    drawRoundedRect(ctx, 300, 170, 200, 36, 6);
    ctx.fill();
    ctx.stroke();
    
    const getOrderFormattedDate = (order) => {
      if (!order) return new Date().toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const candidate = order.fecha || order.createdAt || order.fechaIngreso || order.updatedAt;
      if (candidate) {
        const d = new Date(candidate);
        if (!isNaN(d.getTime())) {
          return d.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
        }
      }
      if (typeof order.id === "string" && order.id.includes("_")) {
        const parts = order.id.split("_");
        const ts = parseInt(parts[1]);
        if (!isNaN(ts) && ts > 100000000000) {
          const d = new Date(ts);
          if (!isNaN(d.getTime())) {
            return d.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
          }
        }
      }
      return new Date().toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    };

    const dateFormatted = getOrderFormattedDate(o);
    ctx.fillText(`Fecha:  ${dateFormatted}`, 400, 194);
    ctx.textAlign = "left";
    
    // 4. Title Banner Capsule
    ctx.fillStyle = "#000000";
    drawRoundedRect(ctx, 40, 230, 720, 40, 10);
    ctx.fill();
    
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(55, 250);
    ctx.lineTo(105, 250);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(695, 250);
    ctx.lineTo(745, 250);
    ctx.stroke();
    
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("HOJA DE RECEPCIÓN DE VEHÍCULO", 400, 256);
    ctx.textAlign = "left";
    
    // 5. Metadata section
    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(400, 300);
    ctx.lineTo(400, 470);
    ctx.stroke();
    
    ctx.fillStyle = "#000000";
    ctx.font = "bold 15px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("DATOS DEL CLIENTE", 50, 312);
    ctx.fillText("DETALLES DEL VEHÍCULO", 420, 312);
    
    const drawMetaRow = (c2d, iconType, label, value, startX, startY, lineStartXOffset = 130) => {
      c2d.beginPath();
      c2d.arc(startX + 12, startY + 4, 12, 0, Math.PI * 2);
      c2d.fillStyle = "#f59e0b";
      c2d.fill();
      
      c2d.fillStyle = "#000000";
      c2d.strokeStyle = "#000000";
      c2d.lineWidth = 1.5;
      const cx = startX + 12;
      const cy = startY + 4;
      if (iconType === "user") {
        c2d.beginPath();
        c2d.arc(cx, cy - 3, 3, 0, Math.PI * 2);
        c2d.fill();
        c2d.beginPath();
        c2d.arc(cx, cy + 8, 6, Math.PI, Math.PI * 2);
        c2d.fill();
      } else if (iconType === "phone") {
        c2d.lineWidth = 2.5;
        c2d.lineCap = "round";
        c2d.beginPath();
        c2d.arc(cx - 2, cy + 2, 4, Math.PI * 1.0, Math.PI * 1.6);
        c2d.stroke();
      } else if (iconType === "money") { // Fuel pump
        c2d.strokeRect(cx - 4, cy - 4, 8, 10);
        c2d.fillRect(cx - 2, cy - 6, 4, 2);
        c2d.beginPath();
        c2d.arc(cx + 4, cy + 1, 2, 0, Math.PI * 2);
        c2d.stroke();
      } else if (iconType === "car") {
        c2d.fillRect(cx - 6, cy, 12, 4);
        c2d.beginPath();
        c2d.arc(cx - 3, cy + 4, 2, 0, Math.PI * 2);
        c2d.arc(cx + 3, cy + 4, 2, 0, Math.PI * 2);
        c2d.fill();
        c2d.beginPath();
        c2d.moveTo(cx - 4, cy);
        c2d.lineTo(cx - 2, cy - 4);
        c2d.lineTo(cx + 2, cy - 4);
        c2d.lineTo(cx + 4, cy);
        c2d.closePath();
        c2d.stroke();
      } else if (iconType === "calendar") {
        c2d.strokeRect(cx - 5, cy - 4, 10, 8);
        c2d.fillRect(cx - 3, cy - 6, 2, 2);
        c2d.fillRect(cx + 1, cy - 6, 2, 2);
      } else if (iconType === "plate") {
        c2d.strokeRect(cx - 7, cy - 4, 14, 8);
        c2d.font = "bold 6px sans-serif";
        c2d.textAlign = "center";
        c2d.fillText("Q", cx, cy + 2);
        c2d.textAlign = "left";
      } else if (iconType === "speedometer") {
        c2d.beginPath();
        c2d.arc(cx, cy + 3, 7, Math.PI, Math.PI * 2);
        c2d.stroke();
        c2d.beginPath();
        c2d.moveTo(cx, cy + 3);
        c2d.lineTo(cx + 4, cy - 1);
        c2d.stroke();
      }
      
      c2d.fillStyle = "#374151";
      c2d.font = "14px 'Plus Jakarta Sans', sans-serif";
      c2d.fillText(label, startX + 35, startY + 8);
      
      const lineStartX = startX + lineStartXOffset;
      const lineEndX = startX + 330;
      c2d.strokeStyle = "#e5e7eb";
      c2d.lineWidth = 1;
      c2d.beginPath();
      c2d.moveTo(lineStartX, startY + 11);
      c2d.lineTo(lineEndX, startY + 11);
      c2d.stroke();
      
      c2d.fillStyle = "#111827";
      c2d.font = "bold 14px 'Plus Jakarta Sans', sans-serif";
      
      // Truncate to prevent overlap
      const maxValWidth = lineEndX - lineStartX - 10;
      let displayValue = value;
      if (c2d.measureText(displayValue).width > maxValWidth) {
        while (displayValue.length > 0 && c2d.measureText(displayValue + "...").width > maxValWidth) {
          displayValue = displayValue.slice(0, -1);
        }
        displayValue += "...";
      }
      c2d.fillText(displayValue, lineStartX + 5, startY + 7);
    };

    drawMetaRow(ctx, "user", "Cliente:", o.cliente, 40, 335, 175);
    drawMetaRow(ctx, "phone", "Teléfono:", o.telefono || "S/N", 40, 375, 175);
    drawMetaRow(ctx, "money", "Combustible:", `${o.combustible ?? 50}%`, 40, 415, 175);
    
    const vehName = `${o.marca || ""} ${o.linea || ""}`.trim() || "N/A";
    drawMetaRow(ctx, "car", "Vehículo:", vehName, 410, 335);
    drawMetaRow(ctx, "calendar", "Modelo:", (o.anio || "N/A").toString(), 410, 375);
    drawMetaRow(ctx, "plate", "Placa:", o.placa || "N/A", 410, 415);
    const mileageFormatted = o.kilometraje ? parseInt(o.kilometraje).toLocaleString() : "N/A";
    drawMetaRow(ctx, "speedometer", "Kilometraje:", mileageFormatted, 410, 455);
    
    // 6. Motivos de Ingreso Box (Dynamic Height)
    const motiveY = 495;
    ctx.strokeStyle = "#3b82f6";
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 40, motiveY, 720, motiveBoxHeight, 8);
    ctx.stroke();
    
    ctx.fillStyle = "#3b82f6";
    ctx.font = "bold 12px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("MOTIVO DE INGRESO", 55, motiveY + 22);
    
    ctx.fillStyle = "#111827";
    ctx.font = "13px 'Plus Jakarta Sans', sans-serif";
    motifLines.forEach((line, lineIdx) => {
      ctx.fillText(line, 55, motiveY + 42 + (lineIdx * 18));
    });
    
    // 7. Checklist Table
    ctx.fillStyle = "#000000";
    ctx.font = "bold 15px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("INVENTARIO Y CHECKLIST DE RECEPCIÓN", 40, checklistStart - 15);
    
    ctx.fillStyle = "#000000";
    ctx.fillRect(40, checklistStart, 720, 30);
    
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("PUNTO DE INSPECCIÓN", 55, checklistStart + 19);
    ctx.textAlign = "center";
    ctx.fillText("ESTADO", 320, checklistStart + 19);
    ctx.textAlign = "left";
    ctx.fillText("OBSERVACIONES / OBSERVATION", 435, checklistStart + 19);
    
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(260, checklistStart); ctx.lineTo(260, checklistStart + 30);
    ctx.moveTo(380, checklistStart); ctx.lineTo(380, checklistStart + 30);
    ctx.stroke();
    
    let currentY = checklistStart + 30;
    defaultChecklistItems.forEach((item, index) => {
      if (index % 2 === 0) {
        ctx.fillStyle = "#ffffff";
      } else {
        ctx.fillStyle = "#f9fafb";
      }
      ctx.fillRect(40, currentY, 720, rowHeight);
      
      ctx.strokeStyle = "#e5e7eb";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(40, currentY); ctx.lineTo(40, currentY + rowHeight);
      ctx.moveTo(260, currentY); ctx.lineTo(260, currentY + rowHeight);
      ctx.moveTo(380, currentY); ctx.lineTo(380, currentY + rowHeight);
      ctx.moveTo(760, currentY); ctx.lineTo(760, currentY + rowHeight);
      ctx.moveTo(40, currentY + rowHeight); ctx.lineTo(760, currentY + rowHeight);
      ctx.stroke();
      
      ctx.fillStyle = "#111827";
      ctx.font = "bold 13px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(item.label, 55, currentY + 22);
      
      const checkVal = o.checklist?.[item.id] || { status: "Bueno", note: "" };
      const status = typeof checkVal === "object" ? checkVal.status : checkVal;
      const note = typeof checkVal === "object" ? checkVal.note : "";
      
      if (status === "Bueno") {
        ctx.fillStyle = "#10b981";
      } else if (status === "Regular") {
        ctx.fillStyle = "#f59e0b";
      } else {
        ctx.fillStyle = "#ef4444";
      }
      ctx.font = "bold 12px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(status.toUpperCase(), 320, currentY + 22);
      
      ctx.fillStyle = "#4b5563";
      ctx.font = "12px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "left";
      
      // Truncate note to fit column (350px max width)
      const maxNoteWidth = 760 - 395 - 15;
      let displayNote = note || "-";
      if (ctx.measureText(displayNote).width > maxNoteWidth) {
        while (displayNote.length > 0 && ctx.measureText(displayNote + "...").width > maxNoteWidth) {
          displayNote = displayNote.slice(0, -1);
        }
        displayNote += "...";
      }
      ctx.fillText(displayNote, 395, currentY + 22);
      
      currentY += rowHeight;
    });
    
    // 8. Warning Lights (Dynamic Line Wrap & Height)
    if (hasWarningLights) {
      const lightsY = checklistEnd + 30;
      ctx.fillStyle = "#000000";
      ctx.font = "bold 14px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("🚨 TESTIGOS ACTIVOS AL INGRESO", 40, lightsY);
      
      let lx = 40;
      let ly = lightsY + 12;
      o.luces.forEach(l => {
        const lDef = warningLightsDef.find(item => item.id === l);
        const lText = lDef ? `${lDef.icon} ${lDef.label}` : l;
        
        ctx.font = "bold 11px 'Plus Jakarta Sans', sans-serif";
        const textWidth = ctx.measureText(lText).width + 16;
        
        if (lx + textWidth > 760) {
          lx = 40;
          ly += 32;
        }
        
        ctx.fillStyle = "rgba(245, 158, 11, 0.08)";
        ctx.strokeStyle = "rgba(245, 158, 11, 0.3)";
        drawRoundedRect(ctx, lx, ly, textWidth, 24, 4);
        ctx.fill();
        ctx.stroke();
        
        ctx.fillStyle = "#f59e0b";
        ctx.fillText(lText, lx + 8, ly + 16);
        
        lx += textWidth + 8;
      });
    }
    
    // 10. Footer Section Page 1
    const footerY = lightsEnd + 20;
    const footerHeight = page1End - footerY;
    ctx.fillStyle = "#0a0c10";
    ctx.fillRect(0, footerY, canvas.width, footerHeight);
    
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, footerY);
    ctx.lineTo(canvas.width, footerY);
    ctx.stroke();
    
    const drawFooterBadge = (c2d, iconType, text, cx, cy) => {
      c2d.fillStyle = "#f59e0b";
      c2d.beginPath();
      c2d.arc(cx, cy, 14, 0, Math.PI * 2);
      c2d.fill();
      
      c2d.strokeStyle = "#000000";
      c2d.fillStyle = "#000000";
      c2d.lineWidth = 1.5;
      if (iconType === "shield") {
        c2d.beginPath();
        c2d.moveTo(cx - 5, cy - 6);
        c2d.lineTo(cx + 5, cy - 6);
        c2d.lineTo(cx + 5, cy);
        c2d.quadraticCurveTo(cx + 5, cy + 6, cx, cy + 9);
        c2d.quadraticCurveTo(cx - 5, cy + 6, cx - 5, cy);
        c2d.closePath();
        c2d.stroke();
      } else if (iconType === "handshake") {
        c2d.beginPath();
        c2d.arc(cx - 3, cy, 3, 0, Math.PI * 2);
        c2d.arc(cx + 3, cy, 3, 0, Math.PI * 2);
        c2d.fill();
      } else if (iconType === "gear") {
        c2d.beginPath();
        c2d.arc(cx, cy, 4, 0, Math.PI * 2);
        c2d.stroke();
        for (let a = 0; a < 360; a += 60) {
          const rad = a * Math.PI / 180;
          c2d.fillRect(cx + Math.cos(rad) * 5 - 1.5, cy + Math.sin(rad) * 5 - 1.5, 3, 3);
        }
      } else if (iconType === "check") {
        c2d.beginPath();
        c2d.moveTo(cx - 4, cy);
        c2d.lineTo(cx - 1, cy + 3);
        c2d.lineTo(cx + 5, cy - 3);
        c2d.stroke();
      }
      
      c2d.fillStyle = "#ffffff";
      c2d.font = "bold 9px 'Plus Jakarta Sans', sans-serif";
      c2d.textAlign = "center";
      const words = text.split(" ");
      if (words.length > 1) {
        c2d.fillText(words.slice(0, Math.ceil(words.length / 2)).join(" "), cx, cy + 28);
        c2d.fillText(words.slice(Math.ceil(words.length / 2)).join(" "), cx, cy + 38);
      } else {
        c2d.fillText(text, cx, cy + 28);
      }
    };
    
    const badgeY = footerY + 35;
    drawFooterBadge(ctx, "shield", "CALIDAD GARANTIZADA", 100, badgeY);
    drawFooterBadge(ctx, "handshake", "EXPERIENCIA Y CONFIANZA", 300, badgeY);
    drawFooterBadge(ctx, "gear", "SERVICIO PROFESIONAL", 500, badgeY);
    drawFooterBadge(ctx, "check", "COMPROMISO CON NUESTROS CLIENTES", 700, badgeY);
    
    ctx.fillStyle = "#f59e0b";
    ctx.font = "bold 24px 'Dancing Script', cursive";
    ctx.textAlign = "center";
    ctx.fillText("¡Gracias por confiar en Los Pits!", 400, footerY + 110);
    ctx.textAlign = "left";
    
    // Draw Page 2 if hasPhotos is true
    if (hasPhotos) {
      const page2Start = page1End;
      
      // 1. Visual Page Divider
      ctx.fillStyle = "#f3f4f6";
      ctx.fillRect(0, page2Start, 800, 15);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, page2Start + 7);
      ctx.lineTo(800, page2Start + 7);
      ctx.stroke();

      // 2. Compact Page 2 Header Box
      const p2HeaderY = page2Start + 15;
      ctx.fillStyle = "#0a0c10";
      ctx.fillRect(0, p2HeaderY, 800, 80);
      
      // Slanted divider
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(540, p2HeaderY);
      ctx.lineTo(500, p2HeaderY + 80);
      ctx.stroke();

      // Brand Title
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 26px 'Orbitron', sans-serif";
      ctx.fillText("LOS PITS", 40, p2HeaderY + 48);
      
      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 9px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("ANEXO DE FOTOS DE INGRESO DE VEHÍCULO", 40, p2HeaderY + 65);
      
      // Right metadata reference
      ctx.fillStyle = "#ffffff";
      ctx.font = "12px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(`Placa: ${o.placa || "N/A"}`, 560, p2HeaderY + 35);
      
      let clientTrunc = o.cliente || "N/A";
      if (ctx.measureText(`Cliente: ${clientTrunc}`).width > 200) {
        while (ctx.measureText(`Cliente: ${clientTrunc}...`).width > 200 && clientTrunc.length > 0) {
          clientTrunc = clientTrunc.slice(0, -1);
        }
        clientTrunc += "...";
      }
      ctx.fillText(`Cliente: ${clientTrunc}`, 560, p2HeaderY + 55);

      // 3. Draw Photos Grid
      const photosStartY = p2HeaderY + 110;
      let px = 40;
      let py = photosStartY;
      
      loadedImages.forEach((img, index) => {
        if (img) {
          if (index > 0 && index % 2 === 0) {
            px = 40;
            py += 285;
          }
          // Border frame
          ctx.strokeStyle = "#e5e7eb";
          ctx.lineWidth = 1;
          ctx.strokeRect(px, py, 340, 255);
          
          // Draw proportionally
          drawImageProportional(ctx, img, px, py, 340, 255);
          px += 380;
        }
      });

      // 4. Page 2 Footer Section
      const p2FooterY = canvas.height - 100;
      ctx.fillStyle = "#0a0c10";
      ctx.fillRect(0, p2FooterY, canvas.width, 100);
      
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, p2FooterY);
      ctx.lineTo(canvas.width, p2FooterY);
      ctx.stroke();
      
      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 18px 'Dancing Script', cursive";
      ctx.textAlign = "center";
      ctx.fillText("¡Gracias por confiar en Los Pits!", 400, p2FooterY + 60);
      ctx.textAlign = "left";
    }

    // Trigger PDF Download
    const dataURL = canvas.toDataURL("image/jpeg", 0.95);
    const pdf = new jsPDF("p", "px", [800, canvas.height]);
    pdf.addImage(dataURL, "JPEG", 0, 0, 800, canvas.height);
    if (share) return pdf;
    pdf.save(`Recepcion_${o.placa || "auto"}.pdf`);
  };

  const eliminarOrden = (id) => {
    const target = (ordenes || []).find(o => o.id === id);
    if (window.confirm("¿Seguro que deseas eliminar esta orden? Se resguardará en la Papelera de Reciclaje por 30 días.")) {
      if (softDelete && target) {
        softDelete("taller", target, usuarioActual?.user);
      }
      setOrdenes(ordenes.filter((o) => o.id !== id));
    }
  };

  const handleConvertExpressToOrder = (q) => {
    if (!q) return;
    const fullPlaca = q.placa || (q.plateNumber ? `${q.platePrefix || "P"}-${q.plateNumber}` : "P-000XXX");
    const newOrder = {
      id: Date.now(),
      _isNewOffline: true,
      isOfflineCreated: true,
      cliente: q.cliente || "Cliente General",
      telefono: q.telefono || "",
      nit: q.nit || "C/F",
      nombreFacturacion: q.nombreFacturacion || q.cliente || "Cliente General",
      vehiculo: `${q.marca || ""} ${q.linea || ""} (${fullPlaca})`.trim(),
      placa: fullPlaca,
      marca: q.marca || "",
      linea: q.linea || "",
      anio: q.anio || "",
      color: q.color || "",
      kilometraje: q.kilometraje || "",
      chasis: q.chasis || "",
      combustible: 50,
      luces: [],
      checklist: {},
      trabajo: (q.servicios || []).map(s => s.desc).filter(Boolean).join(", ") || "Reparación General",
      mecanico: "",
      estado: "En proceso de diagnóstico y presupuesto",
      precio: q.subtotalLabor || 0,
      total: q.total || 0,
      anticipo: 0,
      metodoPago: "Efectivo",
      presupuestoDetallado: [
        ...(q.servicios || []).map(s => ({
          id: s.id || Date.now(),
          type: "labor",
          desc: s.desc || "Mano de obra",
          price: parseFloat(s.price) || 0
        })),
        ...(q.repuestos || []).map(r => ({
          id: r.id || Date.now(),
          type: "part",
          desc: r.name || "Repuesto",
          brand: r.brand || "",
          qty: parseFloat(r.qty) || 1,
          unitPrice: parseFloat(r.price) || 0,
          totalPrice: (parseFloat(r.qty) || 1) * (parseFloat(r.price) || 0)
        }))
      ],
      presupuesto: {
        labor: (q.servicios || []).map(s => ({ desc: s.desc, price: parseFloat(s.price) || 0 })),
        parts: (q.repuestos || []).map(r => ({ desc: r.name, brand: r.brand, qty: parseFloat(r.qty) || 1, salePrice: parseFloat(r.price) || 0, price: parseFloat(r.price) || 0 }))
      },
      descuentoMonto: q.descuento || 0,
      notas: q.notas || "",
      fecha: new Date().toISOString()
    };

    setOrdenes(prev => [newOrder, ...(Array.isArray(prev) ? prev : [])]);
  };

  return (
    <div style={styles.container} className="animate-fade-in">
      {/* Module Header */}
      <div style={{ ...styles.header, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <h1 style={styles.title}>Taller de Mecánica</h1>
          <p>
            {isWorker 
              ? `Panel de Trabajos Asignados a: ${usuarioActual.user}` 
              : "Gestión de reparaciones, diagnósticos y mecánicos."}
          </p>
        </div>

        {isManager && (
          <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setShowMissingCostsPanel(true)}
              className="btn"
              title="Trabajos externos sin costo registrado"
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                background: missingExternalCosts.length > 0 ? "linear-gradient(135deg, rgba(239,68,68,0.18), rgba(239,68,68,0.06))" : "rgba(255,255,255,0.04)",
                border: `1px solid ${missingExternalCosts.length > 0 ? "rgba(239,68,68,0.5)" : "rgba(255,255,255,0.1)"}`,
                color: missingExternalCosts.length > 0 ? "#fca5a5" : "var(--text-muted)",
                fontWeight: "700",
                padding: "10px 16px",
                borderRadius: "10px"
              }}
            >
              🔔 Costos externos
              {missingExternalCosts.length > 0 && (
                <span className="notif-pin notif-pin-floating">{missingExternalCosts.length}</span>
              )}
            </button>
            <button
              type="button"
              id="taller-paquetes-servicio"
              onClick={() => { setPaqueteDraft(null); setShowPaquetesManager(true); }}
              className="btn"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                background: "linear-gradient(135deg, rgba(59,130,246,0.18), rgba(168,85,247,0.18))",
                border: "1px solid rgba(168,85,247,0.45)",
                color: "#e9d5ff",
                fontWeight: "700",
                padding: "10px 16px",
                borderRadius: "10px"
              }}
            >
              📦 Paquetes de Servicio
            </button>
            <button
              type="button"
              onClick={() => setShowExpressQuoteModal(true)}
              className="btn"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                backgroundColor: "#f59e0b",
                background: "linear-gradient(135deg, #f59e0b, #d97706)",
                color: "#000",
                fontWeight: "800",
                fontSize: "0.95rem",
                padding: "11px 20px",
                borderRadius: "12px",
                boxShadow: "0 4px 18px rgba(245, 158, 11, 0.4)",
                cursor: "pointer",
                border: "none",
                transition: "all 0.2s ease"
              }}
            >
              <Zap size={18} color="#000" /> ⚡ Cotización Rápida Express
            </button>
          </div>
        )}
      </div>

      {/* Main Layout Grid */}
      <div style={puedeIngresarOrdenes ? styles.managerGrid : styles.workerGrid} className={puedeIngresarOrdenes ? "taller-grid-ingreso" : ""}>
        
        {/* Left Column: Create Order Form (Admin/Cajero y colaboradores autorizados) */}
        {puedeIngresarOrdenes && esMovil && !formMovilAbierto && (
          <button id="taller-nueva-orden-movil" type="button" className="boton-nuevo-movil" onClick={() => setFormMovilAbierto(true)}>
            <Plus size={22} /> Nueva orden de reparación
          </button>
        )}
        {puedeIngresarOrdenes && (!esMovil || formMovilAbierto) && (
          <div className="glass-panel" style={styles.formCard}>
            <div style={styles.formHeader}>
              <Plus size={20} color="var(--color-primary)" />
              <h3 style={styles.formTitle}>Nueva Orden de Reparación</h3>
              {esMovil && (
                <button type="button" onClick={() => setFormMovilAbierto(false)} style={{ marginLeft: "auto", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#fff", borderRadius: "10px", padding: "6px 12px", fontWeight: 700 }}>
                  Cerrar
                </button>
              )}
            </div>

            {ingresoExitosoMsg && (
              <div style={{
                backgroundColor: "rgba(16, 185, 129, 0.2)",
                border: "2px solid #10b981",
                color: "#34d399",
                padding: "12px 16px",
                borderRadius: "12px",
                marginBottom: "16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "1.4rem" }}>✅</span>
                  <div>
                    <div style={{ fontWeight: "800", fontSize: "0.95rem" }}>¡Vehículo Ingresado con Éxito!</div>
                    <div style={{ fontSize: "0.8rem", color: "#a7f3d0" }}>
                      {ingresoExitosoMsg.vehiculo} ({ingresoExitosoMsg.cliente}) ya está en Trabajos en Proceso.
                    </div>
                  </div>
                </div>
                <button 
                  type="button" 
                  onClick={() => setIngresoExitosoMsg(null)}
                  style={{ background: "none", border: "none", color: "#34d399", cursor: "pointer", fontSize: "1.2rem", fontWeight: "bold" }}
                >
                  &times;
                </button>
              </div>
            )}
            
            <form key={formResetKey} onSubmit={crearOrden} style={styles.form}>

              {/* 👤 Primero los datos del cliente: verifica si ya está registrado y muestra sus vehículos */}
              <RecepcionCliente
                telefono={telefono}
                cliente={cliente}
                onTelefonoChange={(v) => setTelefono(v)}
                onClienteChange={(v) => setCliente(v)}
                onSeleccionarCliente={(c) => {
                  setTelefono(c.telefono || "");
                  setCliente(c.nombre || "");
                  if (c.nit && !nit.trim()) setNit(c.nit);
                  if (c.nombreFacturacion && !nombreFacturacion.trim()) setNombreFacturacion(c.nombreFacturacion);
                }}
                onSeleccionarVehiculo={(v) => {
                  const parsed = parsePlate(v.placa || "");
                  setPlatePrefix(parsed.prefix || "P");
                  setPlateNumber(parsed.number || "");
                  setMarca(v.marca || "");
                  setLinea(v.linea || "");
                  setAnio(v.anio || v.modelo || "");
                  setColor(v.color || "");
                  setChasis(v.chasis || "");
                }}
                onNuevoVehiculo={() => {
                  setPlatePrefix("P");
                  setPlateNumber("");
                  setMarca("");
                  setLinea("");
                  setAnio("");
                  setColor("");
                  setChasis("");
                  setKilometraje("");
                }}
                placaActual={platePrefix === "Extranjera" ? plateNumber : `${platePrefix}-${plateNumber}`}
                clientes={clientes}
                vehiculos={vehiculos}
                ordenes={ordenes}
                carwash={carwash}
                
              />
              {/* Placa - Dedicated Full Width Row like Carwash (First field) */}
              <div style={{ ...styles.inputGroup, position: "relative" }}>
                <label style={styles.label}>Placa *</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <select
                    className="input-field"
                    value={platePrefix}
                    onChange={(e) => setPlatePrefix(e.target.value)}
                    style={{ width: "110px", padding: "4px 8px", cursor: "pointer" }}
                  >
                    <option value="P">P</option>
                    <option value="A">A</option>
                    <option value="MI">MI</option>
                    <option value="CD">CD</option>
                    <option value="C">C</option>
                    <option value="M">M</option>
                    <option value="DIS">DIS</option>
                    <option value="Extranjera">Extranjera</option>
                  </select>
                  <input
                    placeholder="123XYZ"
                    className="input-field"
                    value={plateNumber}
                    onChange={(e) => handlePlacaInput(e.target.value.toUpperCase())}
                    onBlur={(e) => {
                      if (isSubmittingFormRef.current) return;
                      const val = e.target.value.trim().toUpperCase();
                      const fullPlc = platePrefix === "Extranjera" ? val : `${platePrefix}-${val}`;
                      if (val) {
                        const match = (vehiculos || []).find(v => v.placa?.toUpperCase().trim() === fullPlc || v.placa?.toUpperCase().trim() === val);
                        if (match && !cliente.trim()) {
                          selectVehiculoSuggestion(match);
                        }
                      }
                      setTimeout(() => setActiveFieldSuggestions(null), 200);
                    }}
                    style={{ flex: 1, textTransform: "uppercase" }}
                  />
                </div>
                {activeFieldSuggestions === "placa" && suggestions.length > 0 && (
                  <ul className="suggestions-list">
                    {suggestions.map((s, idx) => (
                      <li 
                        key={idx} 
                        className="suggestion-item"
                        onMouseDown={() => selectVehiculoSuggestion(s)}
                      >
                        <strong>{s.placa || "Sin Placa"}</strong> - {s.marca} {s.linea} ({s.color})
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Optional billing data fields */}
              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>NIT (Opcional)</label>
                  <input
                    placeholder="Ej. 1234567-8"
                    className="input-field"
                    autoComplete="off"
                    name="orden-nit-facturacion"
                    value={nit}
                    onChange={(e) => setNit(e.target.value)}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 2 }}>
                  <label style={styles.label}>Nombre de Facturación (Opcional)</label>
                  <input
                    placeholder="Ej. Juan López / Distribuidora XYZ"
                    className="input-field"
                    autoComplete="off"
                    name="orden-nombre-facturacion"
                    value={nombreFacturacion}
                    onChange={(e) => setNombreFacturacion(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Marca *</label>
                  <input
                    placeholder="Toyota, Honda..."
                    className="input-field"
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Línea *</label>
                  <input
                    placeholder="Hilux, Civic..."
                    className="input-field"
                    value={linea}
                    onChange={(e) => setLinea(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Año</label>
                  <input
                    type="number"
                    placeholder="2020"
                    className="input-field"
                    value={anio}
                    onChange={(e) => setAnio(e.target.value)}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Color</label>
                  <input
                    placeholder="Gris, Rojo..."
                    className="input-field"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Kilometraje</label>
                  <input
                    type="number"
                    placeholder="120000"
                    className="input-field"
                    value={kilometraje}
                    onChange={(e) => setKilometraje(e.target.value)}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1, position: "relative" }}>
                  <label style={styles.label}>Chasis / VIN</label>
                  <input
                    placeholder="Ej. 1HGCR2F8..."
                    className="input-field"
                    value={chasis}
                    onChange={(e) => handleChasisInput(e.target.value)}
                    onBlur={() => setTimeout(() => setActiveFieldSuggestions(null), 200)}
                    style={{ textTransform: "uppercase" }}
                  />
                  {activeFieldSuggestions === "chasis" && suggestions.length > 0 && (
                    <ul className="suggestions-list">
                      {suggestions.map((s, idx) => (
                        <li 
                          key={idx} 
                          className="suggestion-item"
                          onMouseDown={() => selectVehiculoSuggestion(s)}
                        >
                          <strong>{s.chasis}</strong> - {s.marca} {s.linea} ({s.placa || "Sin Placa"})
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Nivel de Combustible Semicírculo interactivo */}
              <div style={styles.inputGroup}>
                <label style={styles.label}>Nivel de Combustible</label>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", width: "100%", padding: "10px 0" }}>
                  <div style={{ position: "relative", width: "120px", height: "65px", display: "flex", justifyContent: "center", alignItems: "flex-end" }}>
                    <svg width="120" height="60" viewBox="0 0 100 50">
                      {/* Background Arc */}
                      <path
                        d="M 15 45 A 35 35 0 0 1 85 45"
                        fill="none"
                        stroke="rgba(255, 255, 255, 0.08)"
                        strokeWidth="10"
                        strokeLinecap="round"
                      />
                      {/* Filled Arc */}
                      <path
                        d="M 15 45 A 35 35 0 0 1 85 45"
                        fill="none"
                        stroke="var(--color-primary)"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray="110"
                        strokeDashoffset={110 - (110 * (combustible / 100))}
                        style={{ transition: "stroke-dashoffset 0.3s ease" }}
                      />
                      {/* Needle pointing to value */}
                      <line
                        x1="50"
                        y1="45"
                        x2={50 + 30 * Math.cos(((combustible / 100) * 180 - 180) * Math.PI / 180)}
                        y2={45 + 30 * Math.sin(((combustible / 100) * 180 - 180) * Math.PI / 180)}
                        stroke="#ef4444"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        style={{ transition: "all 0.3s ease" }}
                      />
                      {/* Center cap */}
                      <circle cx="50" cy="45" r="4" fill="#fff" />
                    </svg>
                    
                    {/* Text indicators */}
                    <span style={{ position: "absolute", left: "-5px", bottom: "5px", fontSize: "0.7rem", fontWeight: "bold", color: "var(--text-muted)" }}>V (Vacío)</span>
                    <span style={{ position: "absolute", right: "-5px", bottom: "5px", fontSize: "0.7rem", fontWeight: "bold", color: "var(--text-muted)" }}>Ll (Lleno)</span>
                    <span style={{ position: "absolute", bottom: "-15px", fontSize: "0.85rem", fontWeight: "800", color: "#fff" }}>{combustible}%</span>
                  </div>
                  
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={combustible}
                    onChange={(e) => setCombustible(parseInt(e.target.value))}
                    style={{ width: "100%", marginTop: "15px", accentColor: "var(--color-primary)", cursor: "pointer" }}
                  />
                </div>
              </div>

              {/* Luces de Advertencia del Tablero */}
              <div style={styles.inputGroup}>
                <label style={styles.label}>Luces de Advertencia en el Tablero</label>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", width: "100%", justifyContent: "space-between", marginTop: "5px" }}>
                  {warningLightsList.map((light) => {
                    const isActive = luces.includes(light.id);
                    return (
                      <button
                        key={light.id}
                        type="button"
                        onClick={() => {
                          if (luces.includes(light.id)) {
                            setLuces(luces.filter(l => l !== light.id));
                          } else {
                            setLuces([...luces, light.id]);
                          }
                        }}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: "6px",
                          padding: "8px 4px",
                          borderRadius: "8px",
                          backgroundColor: isActive ? light.glow : "rgba(255, 255, 255, 0.02)",
                          border: `1px solid ${isActive ? light.color : "rgba(255, 255, 255, 0.1)"}`,
                          color: isActive ? "#fff" : "var(--text-muted)",
                          cursor: "pointer",
                          transition: "all 0.2s ease",
                          flex: 1,
                          minWidth: "60px"
                        }}
                      >
                        <span style={{ fontSize: "1.3rem", filter: isActive ? `drop-shadow(0 0 5px ${light.color})` : "grayscale(80%)" }}>
                          {light.icon}
                        </span>
                        <span style={{ fontSize: "0.62rem", fontWeight: "600", whiteSpace: "nowrap", letterSpacing: "-0.01em" }}>{light.label}</span>
                      </button>
                    );
                  })}
                </div>
                {/* Inline custom warning light adder */}
                <div style={{ display: "flex", gap: "8px", marginTop: "10px", alignItems: "center" }}>
                  <input
                    placeholder="Añadir Testigo (Ej. Freno de mano)"
                    id="custom-warning-label"
                    className="input-field"
                    style={{ flex: 1, padding: "8px 12px", fontSize: "0.85rem" }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const val = e.target.value.trim();
                        if (val) {
                          const newId = `custom_${Date.now()}`;
                          setWarningLightsList([...warningLightsList, { id: newId, label: val, color: "#f59e0b", glow: "rgba(245, 158, 11, 0.4)", icon: "⚠️" }]);
                          e.target.value = "";
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: "8px 12px", fontSize: "0.85rem" }}
                    onClick={() => {
                      const inputEl = document.getElementById("custom-warning-label");
                      const val = inputEl?.value.trim();
                      if (val) {
                        const newId = `custom_${Date.now()}`;
                        setWarningLightsList([...warningLightsList, { id: newId, label: val, color: "#f59e0b", glow: "rgba(245, 158, 11, 0.4)", icon: "⚠️" }]);
                        inputEl.value = "";
                      }
                    }}
                  >
                    ➕ Testigo
                  </button>
                </div>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Mecánico Asignado (Opcional)</label>
                <div style={styles.inputWrapper}>
                  <UserCheck size={18} style={styles.inputIcon} />
                  <select
                    className="select-field"
                    value={mecanico}
                    onChange={(e) => setMecanico(e.target.value)}
                    style={styles.select}
                  >
                    <option value="">Seleccionar mecánico (Opcional)</option>
                    {mecanicos.map((m, i) => (
                      <option key={i} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "10px", marginBottom: "15px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  id="cajeroComisionApplies"
                  checked={cajeroComisionApplies}
                  onChange={(e) => setCajeroComisionApplies(e.target.checked)}
                  style={{ width: "18px", height: "18px", accentColor: "var(--color-primary)", cursor: "pointer" }}
                />
                <label htmlFor="cajeroComisionApplies" style={{ ...styles.label, margin: 0, cursor: "pointer", fontSize: "0.85rem" }}>
                  Comisión de cajero aplica sobre la mano de obra
                </label>
              </div>

              {/* 🛡️ Orden de garantía con penalización al técnico */}
              {renderGarantiaFields(
                garantiaForm,
                setGarantiaForm,
                plateNumber.trim() ? (platePrefix === "Extranjera" ? plateNumber.trim().toUpperCase() : `${platePrefix}-${plateNumber.trim().toUpperCase()}`) : ""
              )}

              {/* Multiple Motives Tags Editor */}
              <div style={styles.inputGroup}>
                <label style={styles.label}>Motivos de ingreso * (Agrega al menos uno)</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input
                    placeholder="Ej. Cambio de pastillas de frenos, Ruido en motor"
                    className="input-field"
                    value={inputMotivo}
                    onChange={(e) => setInputMotivo(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (inputMotivo.trim()) {
                          setMotivosIngreso([...motivosIngreso, inputMotivo.trim()]);
                          setInputMotivo("");
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      if (inputMotivo.trim()) {
                        setMotivosIngreso([...motivosIngreso, inputMotivo.trim()]);
                        setInputMotivo("");
                      }
                    }}
                    style={{ padding: "0 15px" }}
                  >
                    +
                  </button>
                </div>
                {motivosIngreso.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "8px" }}>
                    {motivosIngreso.map((m, idx) => (
                      <span key={idx} className="badge badge-process" style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", textTransform: "none" }}>
                        {m}
                        <button
                          type="button"
                          onClick={() => setMotivosIngreso(motivosIngreso.filter((_, i) => i !== idx))}
                          style={{ background: "none", border: "none", color: "var(--color-warning)", cursor: "pointer", fontWeight: "bold", padding: 0 }}
                        >
                          &times;
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Checklist 12 Puntos */}
              <div style={styles.inputGroup}>
                <label style={styles.label}>Checklist / Inventario de Recepción (12 Puntos)</label>
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "10px",
                  backgroundColor: "rgba(255, 255, 255, 0.02)",
                  padding: "12px",
                  borderRadius: "10px",
                  border: "1px solid rgba(255, 255, 255, 0.05)"
                }}>
                  {defaultChecklistItems.map((item) => {
                    const currentVal = checklist[item.id] || { status: "Bueno", note: "" };
                    const statusVal = typeof currentVal === "object" ? currentVal.status : currentVal;
                    const noteVal = typeof currentVal === "object" ? currentVal.note : "";
                    
                    return (
                      <div key={item.id} style={{ display: "flex", flexDirection: "column", gap: "6px", borderBottom: "1px solid rgba(255, 255, 255, 0.03)", paddingBottom: "10px", marginBottom: "6px" }}>
                        <span style={{ fontSize: "0.8rem", color: "#fff", fontWeight: "600" }}>{item.label}</span>
                        <div style={{ display: "flex", gap: "4px" }}>
                          {["Bueno", "Regular", "Malo"].map((option) => {
                            const isSel = statusVal === option;
                            let activeBg = "rgba(255,255,255,0.03)";
                            let activeColor = "var(--text-muted)";
                            let borderC = "rgba(255,255,255,0.05)";
                            if (isSel) {
                              if (option === "Bueno") {
                                activeBg = "rgba(16, 185, 129, 0.2)";
                                activeColor = "var(--color-success)";
                                borderC = "rgba(16, 185, 129, 0.4)";
                              } else if (option === "Regular") {
                                activeBg = "rgba(245, 158, 11, 0.2)";
                                activeColor = "var(--color-warning)";
                                borderC = "rgba(245, 158, 11, 0.4)";
                              } else if (option === "Malo") {
                                activeBg = "rgba(239, 68, 68, 0.2)";
                                activeColor = "var(--color-danger)";
                                borderC = "rgba(239, 68, 68, 0.4)";
                              }
                            }
                            return (
                              <button
                                key={option}
                                type="button"
                                onClick={() => setChecklist({ 
                                  ...checklist, 
                                  [item.id]: { 
                                    ...(typeof currentVal === "object" ? currentVal : { note: "" }), 
                                    status: option 
                                  } 
                                })}
                                style={{
                                  flex: 1,
                                  padding: "6px 4px",
                                  fontSize: "0.68rem",
                                  fontWeight: "700",
                                  borderRadius: "4px",
                                  backgroundColor: activeBg,
                                  border: `1px solid ${borderC}`,
                                  color: activeColor,
                                  cursor: "pointer",
                                  transition: "all 0.2s ease"
                                }}
                              >
                                {option === "Bueno" ? "🟢 Bueno" : option === "Regular" ? "🟡 Regular" : "🔴 Malo"}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          placeholder="Nota / Especificación..."
                          className="input-field"
                          value={noteVal}
                          onChange={(e) => setChecklist({
                            ...checklist,
                            [item.id]: {
                              ...(typeof currentVal === "object" ? currentVal : { status: "Bueno" }),
                              note: e.target.value
                            }
                          })}
                          style={{
                            height: "28px",
                            padding: "4px 8px",
                            fontSize: "0.75rem",
                            marginTop: "2px",
                            backgroundColor: "rgba(0,0,0,0.2)"
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Precio Presupuesto (Q) (Opcional)</label>
                <div style={styles.inputWrapper}>
                  <Coins size={18} style={styles.inputIcon} />
                  <input
                    type="number"
                    placeholder="Q 0.00"
                    className="input-field"
                    value={precio}
                    onChange={(e) => setPrecio(e.target.value)}
                    style={styles.input}
                    min="0"
                    step="any"
                  />
                </div>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Fotos de Recepción</label>
                <div style={styles.photoUploadContainer}>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoChange}
                    style={{ display: "none" }}
                    id="taller-photos-input"
                  />
                  <label htmlFor="taller-photos-input" className="btn btn-ghost" style={styles.photoUploadLabel}>
                    📸 Seleccionar Fotos
                  </label>
                  {fotos.length > 0 && (
                    <div style={styles.photoPreviewsGrid}>
                      {fotos.map((f, i) => (
                        <div key={i} style={styles.previewImageWrapper}>
                          <img src={f} alt="Preview" style={styles.previewImage} />
                          <button type="button" onClick={() => removePhoto(i)} style={styles.previewRemoveBtn}>
                            &times;
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <button type="submit" className="btn btn-primary" style={styles.submitBtn}>
                <Wrench size={18} />
                Ingresar Vehículo
              </button>
            </form>
          </div>
        )}

        {/* Right Column: Search and Interactive List */}
        <div style={styles.listColumn}>
          {/* Filter Tabs: Activos vs Historial Entregados */}
          <div style={{ display: "flex", gap: "10px", marginBottom: "12px" }}>
            <button
              type="button"
              onClick={() => setOrderFilterTab("activos")}
              style={{
                flex: 1,
                padding: "10px 14px",
                fontSize: "0.85rem",
                fontWeight: "700",
                borderRadius: "8px",
                border: "none",
                cursor: "pointer",
                backgroundColor: orderFilterTab === "activos" ? "var(--color-primary)" : "rgba(255,255,255,0.06)",
                color: "#fff",
                transition: "all 0.2s ease"
              }}
            >
              🚗 Trabajos en Proceso ({ordenes.filter(o => o.estado !== "Entregado").length})
            </button>
            <button
              type="button"
              onClick={() => setOrderFilterTab("entregados")}
              style={{
                flex: 1,
                padding: "10px 14px",
                fontSize: "0.85rem",
                fontWeight: "700",
                borderRadius: "8px",
                border: "none",
                cursor: "pointer",
                backgroundColor: orderFilterTab === "entregados" ? "var(--color-primary)" : "rgba(255,255,255,0.06)",
                color: "#fff",
                transition: "all 0.2s ease"
              }}
            >
              📜 Historial Entregados ({ordenes.filter(o => o.estado === "Entregado").length})
            </button>
          </div>

          {/* Search Box */}
          <div className="glass-panel" style={styles.searchCard}>
            <Search size={18} style={styles.searchIcon} />
            <input
              type="text"
              placeholder="Buscar por cliente, vehículo, placa o mecánico..."
              style={styles.searchInput}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* List Area */}
          <div style={styles.orderListContainer}>
            {filteredOrdenes.length === 0 ? (
              <div className="glass-panel" style={styles.emptyState}>
                <Wrench size={48} color="var(--text-muted)" style={{ marginBottom: "16px", opacity: 0.4 }} />
                <h3>No hay órdenes encontradas</h3>
                <p>Usa el formulario para agregar una o ajusta los criterios de búsqueda.</p>
              </div>
            ) : (
              <div style={styles.gridList}>
                {filteredOrdenes.map((o) => (
                  <div className="glass-panel" key={o.id} style={styles.orderCard}>
                    {/* Top Row: Client & Badges */}
                    <div style={styles.cardHeader}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <h4 style={styles.clientName}>{o.cliente}</h4>
                          {isManager && (
                            <button
                              onClick={() => {
                                const parsed = parsePlate(o.placa || "");
                                setEditingEntryOrder({
                                  ...o,
                                  _originalPlaca: o.placa || "",
                                  platePrefix: parsed.prefix,
                                  plateNumber: parsed.number,
                                  motivoIngreso: o.motivoIngreso || o.trabajo || ""
                                });
                              }}
                              style={{
                                background: "transparent",
                                border: "none",
                                color: "var(--text-muted)",
                                cursor: "pointer",
                                padding: "4px",
                                borderRadius: "4px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                transition: "all 0.2s ease",
                              }}
                              className="card-edit-btn"
                              title="Editar datos de ingreso"
                            >
                              <Pencil size={12} />
                            </button>
                          )}
                        </div>
                        <p style={styles.vehicleText}>{formatVehicleText(o.vehiculo)}</p>
                      </div>
                      <span className="badge" style={getStatusStyle(o.estado)}>
                        {o.estado !== "Entregado" && o.estado !== "Listo para entrega" && <Clock size={12} style={{ marginRight: "4px" }} />}
                        {o.estado}
                      </span>
                    </div>

                    {/* Middle Row: Assignee, Prices */}
                    <div style={styles.cardBody}>
                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>📋 Motivo:</span>
                        <span style={{ ...styles.infoVal, textAlign: "right", maxWidth: "60%", wordBreak: "break-word" }}>{o.motivoIngreso || o.trabajo || "Sin descripción"}</span>
                      </div>
                      
                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>🔧 Mecánico:</span>
                        {o.mecanico ? (
                          isManager ? (
                            <select
                              value={o.mecanico}
                              onChange={(e) => asignarMecanico(o.id, e.target.value)}
                              className="select-field"
                              style={{
                                padding: "2px 6px",
                                fontSize: "0.8rem",
                                width: "auto",
                                height: "26px",
                                backgroundColor: "rgba(20, 24, 33, 0.9)",
                                border: "1px solid rgba(255, 255, 255, 0.1)",
                                borderRadius: "4px",
                                color: "#fff",
                                margin: 0
                              }}
                            >
                              {!mecanicos.includes(o.mecanico) && (
                                <option value={o.mecanico}>{o.mecanico}</option>
                              )}
                              {mecanicos.map((m, i) => (
                                <option key={i} value={m}>{m}</option>
                              ))}
                            </select>
                          ) : (
                            <span style={styles.infoVal}>{o.mecanico}</span>
                          )
                        ) : (
                          isManager ? (
                            <select
                              value=""
                              onChange={(e) => asignarMecanico(o.id, e.target.value)}
                              className="select-field"
                              style={{
                                padding: "2px 6px",
                                fontSize: "0.8rem",
                                width: "auto",
                                height: "26px",
                                backgroundColor: "rgba(20, 24, 33, 0.9)",
                                border: "1px solid rgba(239, 68, 68, 0.3)",
                                borderRadius: "4px",
                                color: "var(--color-danger)",
                                margin: 0
                              }}
                            >
                              <option value="">⚠️ Asignar...</option>
                              {mecanicos.map((m, i) => (
                                <option key={i} value={m}>{m}</option>
                              ))}
                            </select>
                          ) : (
                            <span style={{ ...styles.infoVal, color: "var(--color-danger)" }}>⚠️ Sin asignar</span>
                          )
                        )}
                      </div>

                      {o.telefono && (
                        <div style={styles.infoRow}>
                          <span style={styles.infoLabel}>📞 Teléfono:</span>
                          <span style={styles.infoVal}>{o.telefono}</span>
                        </div>
                      )}

                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>🚗 Info Auto:</span>
                        <span style={styles.infoVal}>
                          {[o.color, o.anio].filter(Boolean).join(" - ") || "Sin datos"}
                        </span>
                      </div>

                      {o.kilometraje && (
                        <div style={styles.infoRow}>
                          <span style={styles.infoLabel}>🛣️ Kilometraje:</span>
                          <span style={styles.infoVal}>{parseInt(o.kilometraje).toLocaleString()} Km</span>
                        </div>
                      )}

                      {/* Mini Fuel Indicator */}
                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>⛽ Combustible:</span>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <div style={{ width: "60px", height: "6px", backgroundColor: "rgba(255,255,255,0.08)", borderRadius: "3px", overflow: "hidden" }}>
                            <div style={{ width: `${o.combustible ?? 50}%`, height: "100%", backgroundColor: (o.combustible ?? 50) < 20 ? "var(--color-danger)" : "var(--color-primary)" }} />
                          </div>
                          <span style={{ fontSize: "0.75rem", fontWeight: "bold" }}>{o.combustible ?? 50}%</span>
                        </div>
                      </div>

                      {/* Miniature active warning lights */}
                      {o.luces && o.luces.length > 0 && (
                        <div style={styles.infoRow}>
                          <span style={styles.infoLabel}>⚠️ Alertas:</span>
                          <div style={{ display: "flex", gap: "4px" }}>
                            {o.luces.map((luzId) => {
                              const luzDef = warningLightsDef.find(l => l.id === luzId);
                              return luzDef ? (
                                <span
                                  key={luzId}
                                  title={luzDef.label}
                                  style={{
                                    fontSize: "0.95rem",
                                    filter: `drop-shadow(0 0 2px ${luzDef.color})`
                                  }}
                                >
                                  {luzDef.icon}
                                </span>
                              ) : null;
                            })}
                          </div>
                        </div>
                      )}

                      {/* Real-time Taller Washers Sync */}
                      {(o.estado === "En proceso de lavado" || o.estado === "Listo para entrega" || o.estado === "Entregado") && (() => {
                        const linkedWashes = (carwash || []).filter(c => String(c.tallerOrderId) === String(o.id));
                        const assignedWashers = [];
                        linkedWashes.forEach(w => {
                          const washers = w.lavadores || (w.lavador ? w.lavador.split(", ").filter(Boolean) : []);
                          washers.forEach(was => {
                            if (!assignedWashers.includes(was)) {
                              assignedWashers.push(was);
                            }
                          });
                        });
                        return (
                          <div style={styles.infoRow}>
                            <span style={styles.infoLabel}>🧼 Lavador(es):</span>
                            <span style={{ ...styles.infoVal, color: assignedWashers.length > 0 ? "#fff" : "var(--color-warning)" }}>
                              {assignedWashers.length > 0 ? assignedWashers.join(", ") : "⚠️ Esperando en Carwash"}
                            </span>
                          </div>
                        );
                      })()}

                      {/* Anticipos badge si la orden ya tiene anticipos registrados */}
                      {getOrderTotalAnticipos(o) > 0 && (
                        <div style={{
                          ...styles.infoRow,
                          backgroundColor: "rgba(16, 185, 129, 0.08)",
                          border: "1px solid rgba(16, 185, 129, 0.25)",
                          padding: "6px 10px",
                          borderRadius: "8px",
                          margin: "6px 0"
                        }}>
                          <span style={{ ...styles.infoLabel, color: "var(--color-success)", fontWeight: "bold" }}>💵 Anticipos:</span>
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                            <span style={{ fontSize: "0.85rem", fontWeight: "800", color: "#fff" }}>
                              {formatMoney(getOrderTotalAnticipos(o))}
                            </span>
                            {o.total > 0 && (
                              <span style={{ fontSize: "0.72rem", color: "var(--color-warning)", fontWeight: "700" }}>
                                Saldo: {formatMoney(Math.max(0, o.total - getOrderTotalAnticipos(o)))}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>💰 Total Trabajo:
                          {isManager && missingCostOrderIds.has(String(o.id)) && (
                            <span
                              className="notif-pin"
                              title="Trabajo externo sin costo registrado"
                              onClick={() => setShowMissingCostsPanel(true)}
                              style={{ marginLeft: "6px", cursor: "pointer", display: "inline-block" }}
                            >!</span>
                          )}
                        </span>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                          <span style={o.total > 0 ? styles.infoValTotal : { ...styles.infoVal, color: "var(--color-warning)", fontWeight: "bold" }}>
                            {o.total > 0 ? formatMoney(o.total) : "Pendiente de presupuesto"}
                          </span>
                          {/* Button to edit budget detailed items */}
                          {o.estado !== "Entregado" && (isManager || isWorker) && (
                            <button
                              type="button"
                              onClick={() => {
                                setBudgetModalOrder(o);
                                setCurrentBudget(o.presupuesto || { labor: [], parts: [], services: [], discount: 0, insumos: [], tools: [] });
                                setInputDiscount(o.presupuesto?.discount?.toString() || "0");
                                setDiagnosticPhotos((o.fotosDiagnostico || []).map(f => typeof f === 'string' ? { base64: f, comment: '' } : f));
                                setBudgetCajeroComisionApplies(o.cajeroComisionApplies === true);
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                color: "var(--color-primary)",
                                fontSize: "0.75rem",
                                cursor: "pointer",
                                padding: "2px 0 0 0",
                                textDecoration: "underline"
                              }}
                            >
                              {o.total > 0 ? "✏️ Editar Presupuesto" : "📋 Crear Presupuesto"}
                            </button>
                          )}
                          {o.total > 0 && (
                            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                              <button
                                type="button"
                                onClick={() => setPresupuestoFormalOrder(o)}
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: "var(--color-secondary)",
                                  fontSize: "0.75rem",
                                  cursor: "pointer",
                                  padding: "2px 0 0 0",
                                  textDecoration: "underline",
                                  fontWeight: "bold"
                                }}
                              >
                                📄 Ver Presupuesto Formal
                              </button>
                              <span style={{
                                fontSize: "0.7rem",
                                fontWeight: "800",
                                color: o.diagnosticoAutorizado ? "var(--color-success)" : "var(--color-warning)",
                                marginTop: "3px"
                              }}>
                                {o.diagnosticoAutorizado ? "✅ Presupuesto Autorizado" : "⚠️ Pendiente Autorización"}
                              </span>
                            </div>
                          )}

                          {isManager && (o.presupuesto?.parts || []).length > 0 && (
                            <button
                              type="button"
                              onClick={() => setViewingVendorQuotesOrder(o)}
                              style={{
                                backgroundColor: "rgba(99, 102, 241, 0.15)",
                                color: "var(--color-primary)",
                                border: "1px solid rgba(99, 102, 241, 0.4)",
                                padding: "4px 8px",
                                borderRadius: "6px",
                                fontSize: "0.74rem",
                                fontWeight: "800",
                                cursor: "pointer",
                                marginTop: "6px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: "5px"
                              }}
                            >
                              <ShoppingBag size={13} /> Cotizaciones Vendedores ({
                                ((cotizacionesRepuestos || []).find(c => String(c.tallerOrderId) === String(o.id))?.cotizacionesRecibidas || []).length
                              })
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setRecepcionFormalOrder(o)}
                            style={{
                              background: "none",
                              border: "none",
                              color: "var(--color-info)",
                              fontSize: "0.75rem",
                              cursor: "pointer",
                              padding: "2px 0 0 0",
                              textDecoration: "underline",
                              fontWeight: "bold",
                              marginTop: "4px"
                            }}
                          >
                            📋 Ver Hoja de Recepción
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirRevisionModal(o)}
                            style={{
                              background: "none",
                              border: "none",
                              color: o.revisionPreEntrega?.completado ? "#f472b6" : "var(--color-warning)",
                              fontSize: "0.75rem",
                              cursor: "pointer",
                              padding: "2px 0 0 0",
                              textDecoration: "underline",
                              fontWeight: "bold",
                              marginTop: "3px"
                            }}
                          >
                            {o.revisionPreEntrega?.completado ? `✅ Check-list Pre-Entrega (${o.revisionPreEntrega.realizadoPor})` : "📋 Revisión Antes de Entrega"}
                          </button>

                          {/* Botón para Cargar/Ver Anticipos y Recibo */}
                          <button
                            type="button"
                            onClick={() => abrirAnticiposModal(o)}
                            style={{
                              background: "none",
                              border: "none",
                              color: "var(--color-success)",
                              fontSize: "0.75rem",
                              cursor: "pointer",
                              padding: "2px 0 0 0",
                              textDecoration: "underline",
                              fontWeight: "bold",
                              marginTop: "3px"
                            }}
                          >
                            💵 Recibo de Anticipo / Caja {getOrderTotalAnticipos(o) > 0 ? `(${formatMoney(getOrderTotalAnticipos(o))})` : ''}
                          </button>

                          {/* Botón para Ver Relación de Costos y Ganancias */}
                          {isManager && (
                            <button
                              type="button"
                              onClick={() => abrirCostosGananciasModal(o)}
                              style={{
                                background: "none",
                                border: "none",
                                color: "#c084fc",
                                fontSize: "0.75rem",
                                cursor: "pointer",
                                padding: "2px 0 0 0",
                                textDecoration: "underline",
                                fontWeight: "bold",
                                marginTop: "3px"
                              }}
                            >
                              📊 Relación Costos y Ganancias (P&L)
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Respuesta del cliente al presupuesto.
                          Antes solo aparecía en 2 estados exactos y con total > 0 (por eso a veces no salía).
                          Ahora aparece en cualquier orden activa que tenga presupuesto, sin importar el estado. */}
                      {isManager && !o.reparacionNoAutorizada && o.estado !== "Entregado" &&
                        (lineasDePresupuesto(o.presupuesto).length > 0 || (parseFloat(o.total) || 0) > 0) && (
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", margin: "8px 0" }}>
                          <button
                            id={`btn-no-autoriza-${o.id}`}
                            type="button"
                            onClick={() => setAutorizacionModal({ orden: o, modo: "total" })}
                            style={{ flex: "1 1 140px", minHeight: "40px", borderRadius: "10px", border: "1px solid rgba(239,68,68,0.5)", background: "rgba(239,68,68,0.12)", color: "#f87171", fontWeight: 800, fontSize: "0.8rem", cursor: "pointer" }}
                          >
                            ❌ Cliente no autoriza
                          </button>
                          <button
                            id={`btn-autorizacion-parcial-${o.id}`}
                            type="button"
                            onClick={() => setAutorizacionModal({ orden: o, modo: "parcial" })}
                            style={{ flex: "1 1 140px", minHeight: "40px", borderRadius: "10px", border: "1px solid rgba(245,158,11,0.5)", background: "rgba(245,158,11,0.12)", color: "#fbbf24", fontWeight: 800, fontSize: "0.8rem", cursor: "pointer" }}
                          >
                            ✂️ Autorización parcial
                          </button>
                        </div>
                      )}
                      {o.reparacionNoAutorizada && o.estado !== "Entregado" && isManager && (
                        <button
                          id={`btn-cobrar-diagnostico-${o.id}`}
                          type="button"
                          onClick={() => abrirCobroDiagnostico(o)}
                          style={{ width: "100%", minHeight: "40px", margin: "8px 0", borderRadius: "10px", border: "1px solid rgba(16,185,129,0.5)", background: "rgba(16,185,129,0.12)", color: "#34d399", fontWeight: 800, fontSize: "0.85rem", cursor: "pointer" }}
                        >
                          💵 Cobrar diagnóstico ({formatMoney(o.total)}) y cerrar orden
                        </button>
                      )}
                      <RegistrosNoAutorizados orden={o} compacto />
                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>🪙 Comisión (10%):</span>
                        <span style={o.total > 0 ? styles.infoValCom : styles.infoVal}>
                          {o.total > 0 ? formatMoney(o.comision) : "Pendiente"}
                        </span>
                      </div>
                      
                      {/* Alerta de Repuestos Faltantes */}
                      {(() => {
                        const AUTHORIZED_STATUSES = [
                          "En proceso de reparación",
                          "En período de prueba y control de calidad",
                          "En proceso de lavado",
                          "Listo para entrega"
                        ];
                        if (!(o.diagnosticoAutorizado || AUTHORIZED_STATUSES.includes(o.estado)) || o.estado === "Entregado") return null;
                        
                        const missingParts = [];
                        if (o.presupuesto && o.presupuesto.parts) {
                          o.presupuesto.parts.forEach(part => {
                            // If the part already has a purchasePrice > 0 in the budget,
                            // it was already purchased for this order — not missing
                            const partPurchasePrice = part.purchasePrice !== undefined && part.purchasePrice !== null && part.purchasePrice !== ""
                              ? Number(part.purchasePrice)
                              : 0;
                            if (partPurchasePrice > 0) return;

                            const invItem = (workshopInventory || []).find(inv => 
                              (part.code && inv.code && inv.code.toUpperCase().trim() === part.code.toUpperCase().trim()) || 
                              (inv.name || "").toLowerCase().trim() === (part.desc || "").toLowerCase().trim()
                            );
                            const stock = invItem ? invItem.quantity : 0;
                            if (part.qty > stock) {
                              missingParts.push({
                                name: part.desc,
                                brand: part.brand || (invItem ? invItem.brand : ""),
                                needed: part.qty,
                                stock: stock,
                                missingQty: part.qty - stock
                              });
                            }
                          });
                        }

                        if (missingParts.length === 0) return null;

                        return (
                          <div style={{
                            marginTop: "12px",
                            padding: "10px",
                            borderRadius: "8px",
                            backgroundColor: "rgba(239, 68, 68, 0.08)",
                            border: "1px solid rgba(239, 68, 68, 0.25)",
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px"
                          }}>
                            <span style={{ 
                              fontSize: "0.78rem", 
                              color: "var(--color-danger)", 
                              fontWeight: "700", 
                              display: "flex", 
                              alignItems: "center", 
                              gap: "4px" 
                            }}>
                              ⚠️ Faltan Repuestos en Bodega:
                            </span>
                            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                              {missingParts.map((item, idx) => (
                                <div key={idx} style={{ fontSize: "0.75rem", color: "#fff", display: "flex", justifyContent: "space-between" }}>
                                  <span>
                                    • {item.name} {item.brand ? `(${item.brand})` : ""}
                                  </span>
                                  <span style={{ color: "var(--color-danger)", fontWeight: "bold" }}>
                                    Faltan {item.missingQty} ud(s) (Stock: {item.stock}/{item.needed})
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                      {o.fotos && o.fotos.length > 0 && (
                        <div style={{ marginTop: "8px" }}>
                          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>📸 Fotos de Recepción:</span>
                          <div style={styles.cardPhotosGrid}>
                            {o.fotos.map((foto, idx) => (
                              <img 
                                key={idx} 
                                src={foto} 
                                alt={`Trabajo ${idx + 1}`} 
                                style={styles.cardPhotoThumbnail} 
                                onClick={() => setSelectedFullPhoto(foto)}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {o.fotosDiagnostico && o.fotosDiagnostico.length > 0 && (
                        <div style={{ marginTop: "8px" }}>
                          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>📸 Fotos de Diagnóstico:</span>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                            {o.fotosDiagnostico.map((foto, idx) => {
                              const base64 = typeof foto === "string" ? foto : foto.base64;
                              const comment = typeof foto === "object" && foto ? foto.comment : "";
                              return (
                                <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "2px", alignItems: "center" }}>
                                  <img 
                                    src={base64} 
                                    alt={`Diagnóstico ${idx + 1}`} 
                                    style={styles.cardPhotoThumbnail} 
                                    onClick={() => setSelectedFullPhoto(base64)}
                                  />
                                  {comment && (
                                    <span 
                                      style={{ fontSize: "0.65rem", color: "var(--text-muted)", maxWidth: "60px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} 
                                      title={comment}
                                    >
                                      {comment}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Footer Row: Action Buttons */}
                    <div style={styles.cardFooter}>
                      <div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
                        <div style={{ display: "flex", gap: "8px", width: "100%", alignItems: "center" }}>
                          {/* Dropdown Selector */}
                          <select
                            value={o.estado}
                            onChange={(e) => cambiarEstado(o.id, e.target.value)}
                            className="select-field"
                            style={{
                              flex: 1.2,
                              padding: "8px 12px",
                              fontSize: "0.85rem",
                              backgroundColor: "rgba(20, 24, 33, 0.9)",
                              border: "1px solid rgba(255, 255, 255, 0.1)",
                              borderRadius: "8px",
                              color: "#fff",
                              height: "38px"
                            }}
                            disabled={isWorker && (o.estado === "Listo para entrega" || o.estado === "Entregado")}
                          >
                            {[...getPasosActivos(workshopBranding, "taller"), ...(getPasosActivos(workshopBranding, "taller").includes(o.estado) ? [] : [o.estado])].filter(Boolean).map((status) => (
                              <option key={status} value={status} style={{ backgroundColor: "var(--bg-surface)", color: "#fff" }}>
                                {status}
                              </option>
                            ))}
                          </select>

                          {/* Action Button */}
                          {o.estado !== "Entregado" && (
                            o.estado === "En proceso de lavado" ? (
                              <button
                                className="btn btn-ghost"
                                style={{ ...styles.cardActionBtn, flex: 1.8, height: "38px", padding: "0 10px", margin: 0, display: "flex", alignItems: "center", justifyContent: "center", borderColor: "var(--border-glass)", color: "var(--text-muted)", cursor: "not-allowed" }}
                                disabled
                              >
                                <Clock size={14} style={{ marginRight: "4px" }} />
                                <span style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}>🚿 Lavándose en Carwash</span>
                              </button>
                            ) : o.estado === "En proceso de diagnóstico y presupuesto" && o.total === 0 ? (
                              <button
                                onClick={() => {
                                  setBudgetModalOrder(o);
                                  setCurrentBudget(o.presupuesto || { labor: [], parts: [], services: [], discount: 0, insumos: [], tools: [] });
                                  setInputDiscount(o.presupuesto?.discount?.toString() || "0");
                                  setBudgetCajeroComisionApplies(o.cajeroComisionApplies === true);
                                }}
                                className="btn btn-warning-glow"
                                style={{ ...styles.cardActionBtn, flex: 1.8, height: "38px", padding: "0 10px", margin: 0, display: "flex", alignItems: "center", justifyContent: "center" }}
                              >
                                <CheckCircle size={14} />
                                <span style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}>📋 Crear Presupuesto</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => avanzarOrden(o.id)}
                                className={`btn ${
                                  o.estado === "Listo para entrega" 
                                    ? "btn-success-glow" 
                                    : "btn-warning-glow"
                                }`}
                                style={{ ...styles.cardActionBtn, flex: 1.8, height: "38px", padding: "0 10px", margin: 0, display: "flex", alignItems: "center", justifyContent: "center" }}
                                disabled={isWorker && o.estado === "Listo para entrega"}
                              >
                                <CheckCircle size={14} />
                                <span style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}>{getEtiquetaAvance(o.estado)}</span>
                              </button>
                            )
                          )}

                          {/* Delete button (Only Admin/Cajero can delete) */}
                          {isManager && (
                            <button
                              onClick={() => eliminarOrden(o.id)}
                              className="btn-delete"
                              style={{ ...styles.deleteBtn, height: "38px", width: "38px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, padding: 0 }}
                              title="Eliminar Orden"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                        {o.estado !== "Entregado" ? (
                          <div style={{ display: "flex", gap: "6px", width: "100%", flexWrap: "wrap", marginTop: "2px" }}>
                            <button
                              type="button"
                              onClick={() => {
                                setQuickAddOrder(o);
                                setQuickType("part");
                                setQuickDesc("");
                                setQuickQty("1");
                                setQuickCost("");
                                setQuickPrice("");
                                setQuickSuggestions([]);
                                setQuickShowSuggestions(false);
                              }}
                              className="btn btn-ghost"
                              style={{ 
                                flex: "1 1 140px", 
                                height: "34px", 
                                fontSize: "0.78rem", 
                                display: "flex", 
                                alignItems: "center", 
                                justifyContent: "center", 
                                gap: "5px",
                                border: "1px solid var(--color-primary)",
                                color: "var(--color-primary)",
                                borderRadius: "8px",
                                cursor: "pointer",
                                transition: "all 0.2s"
                              }}
                            >
                              <Plus size={13} />
                              <span>⚙️ Cargar Item</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => abrirAnticiposModal(o)}
                              className="btn btn-ghost"
                              style={{ 
                                flex: "1 1 125px", 
                                height: "34px", 
                                fontSize: "0.78rem", 
                                display: "flex", 
                                alignItems: "center", 
                                justifyContent: "center", 
                                gap: "5px",
                                border: "1px solid rgba(16, 185, 129, 0.4)",
                                backgroundColor: "rgba(16, 185, 129, 0.08)",
                                color: "var(--color-success)",
                                borderRadius: "8px",
                                cursor: "pointer",
                                fontWeight: "700",
                                transition: "all 0.2s"
                              }}
                              title="Cargar anticipos e imprimir recibo de caja"
                            >
                              <Receipt size={13} />
                              <span>💵 Anticipo {getOrderTotalAnticipos(o) > 0 ? `(${formatMoney(getOrderTotalAnticipos(o))})` : ''}</span>
                            </button>

                            {isManager && (
                              <button
                                type="button"
                                onClick={() => abrirCostosGananciasModal(o)}
                                className="btn btn-ghost"
                                style={{ 
                                  flex: "1 1 120px", 
                                  height: "34px", 
                                  fontSize: "0.78rem", 
                                  display: "flex", 
                                  alignItems: "center", 
                                  justifyContent: "center", 
                                  gap: "5px",
                                  border: "1px solid rgba(139, 92, 246, 0.4)",
                                  backgroundColor: "rgba(139, 92, 246, 0.08)",
                                  color: "#c084fc",
                                  borderRadius: "8px",
                                  cursor: "pointer",
                                  fontWeight: "700",
                                  transition: "all 0.2s"
                                }}
                                title="Ver relación de costos, precios y estado de resultados"
                              >
                                <TrendingUp size={13} />
                                <span>📊 Costos & P&L</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          isManager && (
                            <div style={{ display: "flex", gap: "6px", width: "100%", marginTop: "2px" }}>
                              <button
                                type="button"
                                onClick={() => abrirAnticiposModal(o)}
                                className="btn btn-ghost"
                                style={{
                                  flex: 1,
                                  height: "30px",
                                  fontSize: "0.74rem",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: "4px",
                                  border: "1px solid rgba(16, 185, 129, 0.3)",
                                  color: "var(--color-success)",
                                  borderRadius: "6px"
                                }}
                              >
                                <Receipt size={12} />
                                <span>Recibos Anticipo ({getOrderAnticiposList(o).length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => abrirCostosGananciasModal(o)}
                                className="btn btn-ghost"
                                style={{
                                  flex: 1,
                                  height: "30px",
                                  fontSize: "0.74rem",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: "4px",
                                  border: "1px solid rgba(139, 92, 246, 0.3)",
                                  color: "#c084fc",
                                  borderRadius: "6px"
                                }}
                              >
                                <TrendingUp size={12} />
                                <span>P&L / Costos</span>
                              </button>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {selectedFullPhoto && createPortal(
        <div style={styles.lightbox} onClick={() => setSelectedFullPhoto(null)}>
          <div style={styles.lightboxContent} onClick={(e) => e.stopPropagation()}>
            <img src={selectedFullPhoto} alt="Vista Completa" style={styles.lightboxImage} />
            <button style={styles.lightboxCloseBtn} onClick={() => setSelectedFullPhoto(null)}>&times;</button>
          </div>
        </div>,
        document.body
      )}

      {/* VENDOR QUOTES COMPARISON MODAL FOR TALLER */}
      {viewingVendorQuotesOrder && createPortal(
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(0, 0, 0, 0.85)",
          backdropFilter: "blur(6px)",
          WebkitBackdropFilter: "blur(6px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 99999,
          padding: "20px"
        }}>
          <div className="glass-panel" style={{
            padding: "26px",
            borderRadius: "16px",
            width: "100%",
            maxWidth: "850px",
            maxHeight: "90vh",
            overflowY: "auto",
            textAlign: "left",
            boxShadow: "0 25px 50px rgba(0,0,0,0.8)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            margin: "auto"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid rgba(255,255,255,0.08)", paddingBottom: "12px" }}>
              <div>
                <h3 style={{ fontSize: "1.3rem", fontWeight: "800", margin: 0, color: "#fff" }}>
                  📦 Cotizaciones de Vendedores Recibidas
                </h3>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.85rem", color: "var(--color-primary)", fontWeight: "600" }}>
                  Orden #{viewingVendorQuotesOrder.id} - Cliente: {viewingVendorQuotesOrder.cliente} ({formatVehicleText(viewingVendorQuotesOrder.vehiculo)})
                </p>
              </div>
              <button 
                type="button"
                onClick={() => setViewingVendorQuotesOrder(null)}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={22} />
              </button>
            </div>

            {/* List of Quotes Received for this Order */}
            {(() => {
              const req = (cotizacionesRepuestos || []).find(c => String(c.tallerOrderId) === String(viewingVendorQuotesOrder.id));
              const cotizaciones = req?.cotizacionesRecibidas || [];

              if (cotizaciones.length === 0) {
                return (
                  <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)" }}>
                    <Clock size={48} style={{ opacity: 0.3, marginBottom: "12px" }} />
                    <p style={{ fontSize: "0.95rem" }}>Aún no se han recibido cotizaciones de vendedores externos para esta orden.</p>
                    <span style={{ fontSize: "0.8rem", color: "var(--color-primary)" }}>
                      💡 La solicitud está visible en el Portal de Cotizaciones de Vendedores.
                    </span>
                  </div>
                );
              }

              return (
                <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                  {cotizaciones.map((cot, idx) => (
                    <div key={idx} style={{
                      backgroundColor: "rgba(255, 255, 255, 0.02)",
                      border: "1px solid rgba(99, 102, 241, 0.3)",
                      borderRadius: "12px",
                      padding: "18px"
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: "10px" }}>
                        <div>
                          <strong style={{ fontSize: "1.1rem", color: "#fff", display: "flex", alignItems: "center", gap: "6px" }}>
                            🏬 {cot.vendedorNombre}
                          </strong>
                          <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                            Fecha envío: {new Date(cot.fechaCotizacion).toLocaleString()}
                          </span>
                        </div>

                        <div style={{ textAlign: "right" }}>
                          <span style={{ fontSize: "0.78rem", color: "var(--text-muted)", display: "block" }}>Total Ofertado:</span>
                          <strong style={{ fontSize: "1.25rem", color: "var(--color-success)" }}>
                            {formatMoney(cot.totalCotizado)}
                          </strong>
                        </div>
                      </div>

                      {/* Offers Table */}
                      <div style={{ overflowX: "auto", marginBottom: "14px" }}>
                        <table style={{ width: "100%", fontSize: "0.82rem", borderCollapse: "collapse" }}>
                          <thead>
                            <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)", color: "var(--text-muted)", textAlign: "left" }}>
                              <th style={{ padding: "6px" }}>Repuesto Solicitado</th>
                              <th style={{ padding: "6px" }}>Marca / Calidad Ofertada</th>
                              <th style={{ padding: "6px", textAlign: "right" }}>Precio (Q)</th>
                              <th style={{ padding: "6px", textAlign: "center" }}>Fotos Repuesto</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(cot.ofertas || []).map((of, oIdx) => (
                              <tr key={oIdx} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                                <td style={{ padding: "8px", color: "#fff", fontWeight: "600" }}>📦 {of.repuestoDesc} (x{of.qty || 1})</td>
                                <td style={{ padding: "8px", color: of.disponible ? "var(--color-secondary)" : "var(--color-danger)" }}>
                                  {of.disponible ? (of.marcaRepuesto || "Ofertado") : "❌ No disponible"}
                                </td>
                                <td style={{ padding: "8px", textAlign: "right", color: "var(--color-success)", fontWeight: "700" }}>
                                  {of.disponible ? formatMoney(of.precio) : "-"}
                                </td>
                                <td style={{ padding: "8px", textAlign: "center" }}>
                                  {(of.fotos || []).length > 0 ? (
                                    <div style={{ display: "flex", gap: "6px", justifyContent: "center" }}>
                                      {of.fotos.map((img, imgIdx) => (
                                        <img
                                          key={imgIdx}
                                          src={img}
                                          alt="Foto"
                                          style={{ width: "36px", height: "36px", objectFit: "cover", borderRadius: "4px", border: "1px solid rgba(255,255,255,0.2)", cursor: "pointer" }}
                                          onClick={() => setSelectedFullPhoto(img)}
                                          title="Ver foto en tamaño completo"
                                        />
                                      ))}
                                    </div>
                                  ) : (
                                    <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Sin fotos</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {cot.notasGenerales && (
                        <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", backgroundColor: "rgba(0,0,0,0.2)", padding: "8px 12px", borderRadius: "6px", marginBottom: "14px" }}>
                          💬 <strong>Notas del Vendedor:</strong> {cot.notasGenerales}
                        </div>
                      )}

                      <div style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ backgroundColor: "var(--color-success)", borderColor: "var(--color-success)", fontWeight: "800", padding: "8px 16px" }}
                          onClick={() => aceptarCotizacionVendedor(viewingVendorQuotesOrder.id, cot)}
                        >
                          ✅ Aceptar Cotización e Integrar Presupuesto
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>,
        document.body
      )}

      {/* 📦 Administrador de Paquetes de Servicio */}
      {showPaquetesManager && typeof setPaquetesServicios === "function" && (
        <ServicePackagesManager
          paquetes={paquetesServicios}
          setPaquetes={setPaquetesServicios}
          workshopInventory={workshopInventory}
          accesoriosInventory={accesoriosInventory}
          usuarioActual={usuarioActual}
          initialDraft={paqueteDraft}
          onClose={() => { setShowPaquetesManager(false); setPaqueteDraft(null); }}
        />
      )}

      {/* Detailed Budget Modal Overlay */}
      {budgetModalOrder && createPortal(
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={{ ...styles.modalContent, width: "96%", maxWidth: "980px", maxHeight: "calc(var(--alto-app, 100vh) - 24px)", boxSizing: "border-box" }}>
            <div style={styles.modalHeader}>
              <h2 style={{ fontSize: "1.4rem", fontWeight: "800", color: "#fff" }}>
                Elaborar Presupuesto: {budgetModalOrder.cliente}
              </h2>
              <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "2px" }}>
                {formatVehicleText(budgetModalOrder.vehiculo)}
              </p>
            </div>

            <div style={{ ...styles.modalBody, overflowY: "visible", flexShrink: 0, paddingRight: 0 }}>
              {/* 📦 Paquetes de Servicio: cargan mano de obra, repuestos e insumos recurrentes */}
              {(() => {
                const paquetesActivos = (paquetesServicios || []).filter(p => p && !p.eliminado);
                const aplicarPaquete = () => {
                  const paq = paquetesActivos.find(p => String(p.id) === String(paqueteSeleccionadoId));
                  if (!paq) {
                    alert("Selecciona un paquete de servicio.");
                    return;
                  }
                  setCurrentBudget(prev => aplicarPaqueteAPresupuesto(prev, paq, workshopInventory, accesoriosInventory));
                  setPaqueteSeleccionadoId("");
                };
                return (
                  <div id="presupuesto-paquetes" style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", padding: "12px", borderRadius: "12px", border: "1px solid rgba(168, 85, 247, 0.3)", background: "linear-gradient(135deg, rgba(59,130,246,0.08), rgba(168,85,247,0.10))", marginBottom: "16px" }}>
                    <span style={{ fontWeight: "800", fontSize: "0.85rem", color: "#d8b4fe", whiteSpace: "nowrap" }}>📦 Paquete de Servicio:</span>
                    <select
                      id="presupuesto-paquete-select"
                      className="select-field"
                      value={paqueteSeleccionadoId}
                      onChange={(e) => setPaqueteSeleccionadoId(e.target.value)}
                      style={{ flex: 1, minWidth: "180px", padding: "8px 10px", fontSize: "0.85rem" }}
                    >
                      <option value="">{paquetesActivos.length === 0 ? "No hay paquetes creados" : "-- Seleccionar paquete --"}</option>
                      {paquetesActivos.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.nombre}{!isWorker ? ` · ${formatMoney(getTotalesPaquete(p).total)}` : ""}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="btn btn-secondary" onClick={aplicarPaquete} disabled={!paqueteSeleccionadoId} style={{ padding: "8px 14px", fontSize: "0.85rem", opacity: paqueteSeleccionadoId ? 1 : 0.5 }}>
                      Aplicar
                    </button>
                    {!isWorker && (
                      <>
                        <button type="button" className="btn btn-ghost" onClick={() => { setPaqueteDraft(null); setShowPaquetesManager(true); }} style={{ padding: "8px 12px", fontSize: "0.8rem" }}>
                          ⚙️ Administrar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => {
                            const tieneLineas = (currentBudget.labor || []).length + (currentBudget.parts || []).length + (currentBudget.insumos || []).length > 0;
                            if (!tieneLineas) {
                              alert("Agrega mano de obra, repuestos o insumos al presupuesto para guardarlo como paquete.");
                              return;
                            }
                            setPaqueteDraft(paqueteDesdePresupuesto(currentBudget, ""));
                            setShowPaquetesManager(true);
                          }}
                          style={{ padding: "8px 12px", fontSize: "0.8rem" }}
                          title="Crear un paquete con las líneas actuales de este presupuesto"
                        >
                          💾 Guardar como paquete
                        </button>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* 🛠️ Mano de Obra */}
              <div style={styles.budgetSection}>
                <h3 style={styles.budgetSecTitle}>🛠️ Mano de Obra</h3>
                <div style={styles.budgetInputRow}>
                  <input
                    placeholder="Descripción del trabajo (ej. Rectificación culata)"
                    className="input-field"
                    value={inputLaborDesc}
                    onChange={(e) => setInputLaborDesc(e.target.value)}
                    style={{ flex: 3 }}
                  />
                  {!isWorker && (
                    <input
                      type="number"
                      placeholder="Q 0"
                      className="input-field"
                      value={inputLaborPrice}
                      onChange={(e) => setInputLaborPrice(e.target.value)}
                      style={{ flex: 1.2 }}
                    />
                  )}
                  <button type="button" className="btn btn-primary" onClick={addLaborItem} style={{ padding: "0 15px", height: "42px" }}>
                    +
                  </button>
                </div>
                <ul style={styles.budgetList}>
                  {(currentBudget.labor || []).map((item, idx) => (
                    <li key={idx} style={styles.budgetItem}>
                      <span style={{ flex: "1 1 180px", minWidth: 0 }}>{item.desc}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        {!isWorker ? (
                          <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                            <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>Q</span>
                            <input
                              type="number"
                              value={item.price !== undefined ? item.price : ""}
                              placeholder="0.00"
                              onChange={(e) => {
                                const val = e.target.value;
                                setCurrentBudget(prev => {
                                  const laborCopy = [...prev.labor];
                                  laborCopy[idx] = { ...laborCopy[idx], price: val === "" ? "" : parseFloat(val) };
                                  return { ...prev, labor: laborCopy };
                                });
                              }}
                              style={{
                                width: "80px",
                                height: "28px",
                                padding: "2px 6px",
                                fontSize: "0.85rem",
                                backgroundColor: "rgba(0,0,0,0.3)",
                                border: "1px solid rgba(255,255,255,0.15)",
                                borderRadius: "6px",
                                color: "#fff",
                                textAlign: "right"
                              }}
                            />
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>(Precio Oculto)</span>
                        )}
                        {!isWorker && (
                          <label
                            title={laborComisiona(item) ? "Genera comisión al técnico (desmarcar para anular)" : "Sin comisión para este trabajo"}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                              fontSize: "0.72rem",
                              fontWeight: "700",
                              cursor: "pointer",
                              padding: "3px 8px",
                              borderRadius: "999px",
                              border: `1px solid ${laborComisiona(item) ? "rgba(16,185,129,0.45)" : "rgba(239,68,68,0.45)"}`,
                              backgroundColor: laborComisiona(item) ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)",
                              color: laborComisiona(item) ? "#34d399" : "#f87171",
                              userSelect: "none",
                              whiteSpace: "nowrap"
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={laborComisiona(item)}
                              onChange={() => toggleLaborComisiona(idx)}
                              style={{ accentColor: "#10b981", cursor: "pointer", margin: 0 }}
                            />
                            Comisión
                          </label>
                        )}
                        <button type="button" onClick={() => deleteLaborItem(idx)} style={styles.btnDeleteBudget}>&times;</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* ⚙️ Repuestos */}
              <div style={styles.budgetSection}>
                <h3 style={styles.budgetSecTitle}>⚙️ Repuestos</h3>
                <div style={styles.budgetInputRow}>
                  <div style={{ position: "relative", flex: 2, display: "flex" }}>
                    <input
                      placeholder="Nombre del repuesto (ej. Pastillas de freno)"
                      className="input-field"
                      value={inputPartDesc}
                      onChange={(e) => {
                        setInputPartDesc(e.target.value);
                        setShowPartSuggestions(true);
                      }}
                      onFocus={() => setShowPartSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowPartSuggestions(false), 250)}
                      style={{ width: "100%" }}
                    />
                    {showPartSuggestions && partSuggestions.length > 0 && (
                      <div style={styles.suggestionsContainer}>
                        {partSuggestions.map((item, idx) => (
                          <div 
                            key={idx}
                            style={styles.suggestionItem}
                            onMouseDown={() => {
                              setInputPartDesc(item.name);
                              if (!isWorker) {
                                setInputPartPurchasePrice(item.purchasePrice.toString());
                                setInputPartSalePrice(item.salePrice.toString());
                              }
                              setShowPartSuggestions(false);
                            }}
                          >
                            <div style={{ fontWeight: "700", color: "#fff", fontSize: "0.85rem" }}>
                              {item.code} - {item.name} {item.brand ? `(${item.brand})` : ""}
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                              Stock: {item.quantity} | Presentación: {item.presentation || "Unidad"} | Marca: {item.brand || "N/A"}{!isWorker && ` | Venta: ${formatMoney(item.salePrice)}`}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <input
                    type="number"
                    placeholder="Cant."
                    className="input-field"
                    value={inputPartQty}
                    onChange={(e) => setInputPartQty(e.target.value)}
                    style={{ width: "75px" }}
                    min="1"
                  />
                  {!isWorker && (
                    <>
                      <input
                        type="number"
                        placeholder="Costo Q"
                        className="input-field"
                        value={inputPartPurchasePrice}
                        onChange={(e) => setInputPartPurchasePrice(e.target.value)}
                        style={{ flex: 0.9 }}
                        min="0"
                      />
                      <input
                        type="number"
                        placeholder="Venta Q"
                        className="input-field"
                        value={inputPartSalePrice}
                        onChange={(e) => setInputPartSalePrice(e.target.value)}
                        style={{ flex: 0.9 }}
                        min="0"
                      />
                    </>
                  )}
                  <button type="button" className="btn btn-primary" onClick={addPartItem} style={{ padding: "0 15px", height: "42px" }}>
                    +
                  </button>
                </div>
                <ul style={styles.budgetList}>
                  {(currentBudget.parts || []).map((item, idx) => (
                    <li key={idx} style={styles.budgetItem}>
                      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                        <span><strong>{item.qty}x</strong> {item.desc} {item.brand ? `(${item.brand})` : ""}</span>
                        {item.origenVenta && (
                          <span style={{ fontSize: "0.72rem", color: "#93c5fd", fontWeight: 700 }}>
                            🛒 Cargado desde {item.origenVenta === "cafeteria" ? "Cafetería" : "Tienda"} (inventario ya descontado)
                          </span>
                        )}
                        {!isWorker && (pagadoItemProveedor(item) > 0 || (item.creditosProveedor || []).length > 0) && (
                          <span style={{ fontSize: "0.72rem", color: "#34d399", fontWeight: 700 }}>
                            💸 {item.proveedor ? `${item.proveedor}: ` : ""}Pagado {formatMoney(pagadoItemProveedor(item))}
                            {costoItemProveedor(item, "parts") > 0 ? ` · Saldo ${formatMoney(Math.max(0, costoItemProveedor(item, "parts") - pagadoItemProveedor(item)))}` : ""}
                            {(item.creditosProveedor || []).length > 0 ? ` · A crédito ${formatMoney((item.creditosProveedor || []).reduce((s, c) => s + (parseFloat(c.monto) || 0), 0))}` : ""}
                          </span>
                        )}
                        {!isWorker ? (
                          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "10px", marginTop: "4px" }}>
                            <span>Costo Q: 
                              <input
                                type="number"
                                value={item.purchasePrice !== undefined ? item.purchasePrice : ""}
                                placeholder="0.00"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCurrentBudget(prev => {
                                    const partsCopy = [...prev.parts];
                                    partsCopy[idx] = { ...partsCopy[idx], purchasePrice: val === "" ? "" : parseFloat(val) };
                                    return { ...prev, parts: partsCopy };
                                  });
                                }}
                                style={{
                                  width: "70px",
                                  height: "24px",
                                  padding: "2px 6px",
                                  fontSize: "0.78rem",
                                  backgroundColor: "rgba(0,0,0,0.3)",
                                  border: "1px solid rgba(255,255,255,0.15)",
                                  borderRadius: "6px",
                                  color: "#fff",
                                  textAlign: "right",
                                  marginLeft: "4px"
                                }}
                              />
                            </span>
                            <span>Venta Q: 
                              <input
                                type="number"
                                value={item.salePrice !== undefined ? item.salePrice : ""}
                                placeholder="0.00"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCurrentBudget(prev => {
                                    const partsCopy = [...prev.parts];
                                    const parsedVal = val === "" ? "" : parseFloat(val);
                                    partsCopy[idx] = { ...partsCopy[idx], salePrice: parsedVal, price: parsedVal };
                                    return { ...prev, parts: partsCopy };
                                  });
                                }}
                                style={{
                                  width: "70px",
                                  height: "24px",
                                  padding: "2px 6px",
                                  fontSize: "0.78rem",
                                  backgroundColor: "rgba(0,0,0,0.3)",
                                  border: "1px solid rgba(255,255,255,0.15)",
                                  borderRadius: "6px",
                                  color: "#fff",
                                  textAlign: "right",
                                  marginLeft: "4px"
                                }}
                              />
                            </span>
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>(Precios Ocultos)</span>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        {!isWorker && (
                          <strong style={{ color: "var(--color-primary)" }}>
                            Sub: {formatMoney(item.qty * (parseFloat(item.salePrice) || 0))}
                          </strong>
                        )}
                        {!isWorker && !item.origenVenta && (
                          <button
                            type="button"
                            onClick={() => setPagoProveedorTarget({ seccion: "parts", idx })}
                            title="Registrar pago, anticipo o crédito al proveedor de este repuesto"
                            style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.4)", color: "#34d399", borderRadius: "6px", padding: "3px 8px", fontSize: "0.72rem", fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}
                          >
                            💸 Proveedor
                          </button>
                        )}
                        <button type="button" onClick={() => deletePartItem(idx)} style={styles.btnDeleteBudget}>&times;</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 🧪 Insumos */}
              <div style={styles.budgetSection}>
                <h3 style={styles.budgetSecTitle}>🧪 Insumos</h3>
                <div style={styles.budgetInputRow}>
                  <input
                    placeholder="Descripción del insumo (ej. Silicona / W40)"
                    className="input-field"
                    value={inputInsumoDesc}
                    onChange={(e) => setInputInsumoDesc(e.target.value)}
                    style={{ flex: 3 }}
                  />
                  <input
                    type="number"
                    placeholder="Cant."
                    className="input-field"
                    value={inputInsumoQty}
                    onChange={(e) => setInputInsumoQty(e.target.value)}
                    style={{ width: "75px" }}
                    min="1"
                  />
                  {!isWorker && (
                    <>
                      <input
                        type="number"
                        placeholder="Costo Q"
                        className="input-field"
                        value={inputInsumoPurchasePrice}
                        onChange={(e) => setInputInsumoPurchasePrice(e.target.value)}
                        style={{ flex: 0.9 }}
                        min="0"
                      />
                      <input
                        type="number"
                        placeholder="Venta Q"
                        className="input-field"
                        value={inputInsumoSalePrice}
                        onChange={(e) => setInputInsumoSalePrice(e.target.value)}
                        style={{ flex: 0.9 }}
                        min="0"
                      />
                    </>
                  )}
                  <button type="button" className="btn btn-primary" onClick={addInsumoItem} style={{ padding: "0 15px", height: "42px" }}>
                    +
                  </button>
                </div>
                <ul style={styles.budgetList}>
                  {(currentBudget.insumos || []).map((item, idx) => (
                    <li key={idx} style={styles.budgetItem}>
                      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                        <span><strong>{item.qty}x</strong> {item.desc}</span>
                        {!isWorker ? (
                          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "10px", marginTop: "4px" }}>
                            <span>Costo Q: 
                              <input
                                type="number"
                                value={item.purchasePrice !== undefined ? item.purchasePrice : ""}
                                placeholder="0.00"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCurrentBudget(prev => {
                                    const insumosCopy = [...prev.insumos];
                                    insumosCopy[idx] = { ...insumosCopy[idx], purchasePrice: val === "" ? "" : parseFloat(val) };
                                    return { ...prev, insumos: insumosCopy };
                                  });
                                }}
                                style={{
                                  width: "70px",
                                  height: "24px",
                                  padding: "2px 6px",
                                  fontSize: "0.78rem",
                                  backgroundColor: "rgba(0,0,0,0.3)",
                                  border: "1px solid rgba(255,255,255,0.15)",
                                  borderRadius: "6px",
                                  color: "#fff",
                                  textAlign: "right",
                                  marginLeft: "4px"
                                }}
                              />
                            </span>
                            <span>Venta Q: 
                              <input
                                type="number"
                                value={item.salePrice !== undefined ? item.salePrice : ""}
                                placeholder="0.00"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCurrentBudget(prev => {
                                    const insumosCopy = [...prev.insumos];
                                    insumosCopy[idx] = { ...insumosCopy[idx], salePrice: val === "" ? "" : parseFloat(val) };
                                    return { ...prev, insumos: insumosCopy };
                                  });
                                }}
                                style={{
                                  width: "70px",
                                  height: "24px",
                                  padding: "2px 6px",
                                  fontSize: "0.78rem",
                                  backgroundColor: "rgba(0,0,0,0.3)",
                                  border: "1px solid rgba(255,255,255,0.15)",
                                  borderRadius: "6px",
                                  color: "#fff",
                                  textAlign: "right",
                                  marginLeft: "4px"
                                }}
                              />
                            </span>
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>(Precios Ocultos)</span>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        {!isWorker && (
                          <strong style={{ color: "var(--color-primary)" }}>
                            Sub: {formatMoney(item.qty * (parseFloat(item.salePrice) || 0))}
                          </strong>
                        )}
                        <button type="button" onClick={() => deleteInsumoItem(idx)} style={styles.btnDeleteBudget}>&times;</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 🧰 Herramienta Especial */}
              <div style={styles.budgetSection}>
                <h3 style={styles.budgetSecTitle}>🧰 Herramienta Especial</h3>
                <div style={styles.budgetInputRow}>
                  <input
                    placeholder="Descripción de la herramienta (ej. Extractor de cojinetes)"
                    className="input-field"
                    value={inputToolDesc}
                    onChange={(e) => setInputToolDesc(e.target.value)}
                    style={{ flex: 3 }}
                  />
                  <input
                    type="number"
                    placeholder="Cant."
                    className="input-field"
                    value={inputToolQty}
                    onChange={(e) => setInputToolQty(e.target.value)}
                    style={{ width: "75px" }}
                    min="1"
                  />
                  {!isWorker && (
                    <input
                      type="number"
                      placeholder="Costo Q"
                      className="input-field"
                      value={inputToolPrice}
                      onChange={(e) => setInputToolPrice(e.target.value)}
                      style={{ flex: 1.2 }}
                      min="0"
                    />
                  )}
                  <button type="button" className="btn btn-primary" onClick={addToolItem} style={{ padding: "0 15px", height: "42px" }}>
                    +
                  </button>
                </div>
                <ul style={styles.budgetList}>
                  {(currentBudget.tools || []).map((item, idx) => (
                    <li key={idx} style={styles.budgetItem}>
                      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                        <span><strong>{item.qty}x</strong> {item.desc}</span>
                        {!isWorker ? (
                          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                            Costo de uso Q: 
                            <input
                              type="number"
                              value={item.price !== undefined ? item.price : ""}
                              placeholder="0.00"
                              onChange={(e) => {
                                const val = e.target.value;
                                setCurrentBudget(prev => {
                                  const toolsCopy = [...prev.tools];
                                  toolsCopy[idx] = { ...toolsCopy[idx], price: val === "" ? "" : parseFloat(val) };
                                  return { ...prev, tools: toolsCopy };
                                });
                              }}
                              style={{
                                width: "70px",
                                height: "24px",
                                padding: "2px 6px",
                                fontSize: "0.78rem",
                                backgroundColor: "rgba(0,0,0,0.3)",
                                border: "1px solid rgba(255,255,255,0.15)",
                                borderRadius: "6px",
                                color: "#fff",
                                textAlign: "right",
                                marginLeft: "4px"
                              }}
                            />
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>(Precio Oculto)</span>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        {!isWorker && (
                          <strong style={{ color: "var(--color-primary)" }}>
                            Sub: {formatMoney(item.qty * (parseFloat(item.price) || 0))}
                          </strong>
                        )}
                        <button type="button" onClick={() => deleteToolItem(idx)} style={styles.btnDeleteBudget}>&times;</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 💼 Servicios Externos / Otros (Solo para Admin / Cajero) */}
              {!isWorker && (
                <div style={styles.budgetSection}>
                  <h3 style={styles.budgetSecTitle}>💼 Servicios Externos / Otros</h3>
                  {carwashPresets && carwashPresets.length > 0 && (
                    <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "10px" }}>
                      <select
                        className="input-field"
                        onChange={(e) => {
                          const selectedVal = e.target.value;
                          if (selectedVal) {
                            const preset = carwashPresets.find(p => p.tipo === selectedVal);
                            if (preset) {
                              setInputServiceDesc(`Carwash: ${preset.tipo}`);
                              setInputServicePurchasePrice("0");
                              setInputServicePrice(preset.precio.toString());
                            }
                          }
                          e.target.value = "";
                        }}
                        style={{ flex: 1 }}
                        defaultValue=""
                      >
                        <option value="" disabled>-- Cargar Servicio de Carwash --</option>
                        {carwashPresets.map((p, idx) => (
                          <option key={idx} value={p.tipo}>
                            🧼 {p.tipo} (Q{formatNumero(p.precio)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="budget-input-row-container" style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "10px" }}>
                    <input
                      placeholder="Servicio (ej. Torno culata / Grúa)"
                      className="input-field"
                      value={inputServiceDesc}
                      onChange={(e) => setInputServiceDesc(e.target.value)}
                      style={{ flex: 2 }}
                    />
                    <input
                      placeholder="Proveedor / Taller externo"
                      className="input-field"
                      list="taller-proveedores-externos"
                      value={inputServiceProveedor}
                      onChange={(e) => setInputServiceProveedor(e.target.value)}
                      style={{ flex: 1.5 }}
                    />
                    <datalist id="taller-proveedores-externos">
                      {[...new Set((ordenes || []).flatMap(o => (o?.presupuesto?.services || []).map(s => String(s?.proveedor || "").trim())).filter(Boolean))].map(p => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                    <input
                      type="number"
                      placeholder="P. Compra"
                      className="input-field"
                      value={inputServicePurchasePrice}
                      onChange={(e) => setInputServicePurchasePrice(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <input
                      type="number"
                      placeholder="P. Venta"
                      className="input-field"
                      value={inputServicePrice}
                      onChange={(e) => setInputServicePrice(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <button type="button" className="btn btn-primary" onClick={addServiceItem} style={{ padding: "0 15px", height: "42px" }}>
                      +
                    </button>
                  </div>
                  <ul style={styles.budgetList}>
                    {(currentBudget.services || []).map((item, idx) => (
                      <li key={idx} style={{ ...styles.budgetItem, flexWrap: "wrap", rowGap: "6px" }}>
                        <div style={{ flex: 1, minWidth: "160px", display: "flex", flexDirection: "column", gap: "4px" }}>
                          <span>{item.desc}</span>
                          <input
                            placeholder="Proveedor"
                            list="taller-proveedores-externos"
                            value={item.proveedor || ""}
                            onChange={(e) => updateServiceField(idx, "proveedor", e.target.value)}
                            style={{
                              height: "26px",
                              padding: "2px 8px",
                              fontSize: "0.78rem",
                              backgroundColor: "rgba(0,0,0,0.25)",
                              border: "1px solid rgba(255,255,255,0.12)",
                              borderRadius: "6px",
                              color: "#fff",
                              maxWidth: "220px"
                            }}
                          />
                          {!(parseFloat(item.purchasePrice) > 0) && !item.sinCosto && (
                            <span style={{ fontSize: "0.72rem", color: "#f87171", fontWeight: "700" }}>
                              ⚠️ Falta registrar el costo del trabajo externo
                            </span>
                          )}
                          {Array.isArray(item.pagos) && item.pagos.length > 0 && (
                            <span style={{ fontSize: "0.72rem", color: "#34d399" }}>
                              Pagado al proveedor: Q{formatNumero(item.pagos.reduce((s, p) => s + (parseFloat(p.monto) || 0), 0))}
                            </span>
                          )}
                          {(item.creditosProveedor || []).length > 0 && (
                            <span style={{ fontSize: "0.72rem", color: "#fbbf24" }}>
                              A crédito con el proveedor: {formatMoney((item.creditosProveedor || []).reduce((s, c) => s + (parseFloat(c.monto) || 0), 0))}
                            </span>
                          )}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            onClick={() => setPagoProveedorTarget({ seccion: "services", idx })}
                            title="Registrar pago, anticipo o crédito al proveedor de este servicio externo"
                            style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.4)", color: "#34d399", borderRadius: "6px", padding: "3px 8px", fontSize: "0.72rem", fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}
                          >
                            💸 Proveedor
                          </button>
                          {!(parseFloat(item.purchasePrice) > 0) && (
                            <label title="Marcar si este servicio no tiene costo (no generará alerta)" style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "0.72rem", color: "var(--text-muted)", cursor: "pointer" }}>
                              <input
                                type="checkbox"
                                checked={!!item.sinCosto}
                                onChange={(e) => updateServiceField(idx, "sinCosto", e.target.checked)}
                                style={{ margin: 0 }}
                              />
                              Sin costo
                            </label>
                          )}
                          {/* Purchase Price Input */}
                          <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Compra: Q</span>
                            <input
                              type="number"
                              value={item.purchasePrice !== undefined ? item.purchasePrice : ""}
                              placeholder="0.00"
                              onChange={(e) => {
                                const val = e.target.value;
                                setCurrentBudget(prev => {
                                  const servicesCopy = [...prev.services];
                                  servicesCopy[idx] = { ...servicesCopy[idx], purchasePrice: val === "" ? "" : parseFloat(val) };
                                  return { ...prev, services: servicesCopy };
                                });
                              }}
                              style={{
                                width: "70px",
                                height: "28px",
                                padding: "2px 6px",
                                fontSize: "0.85rem",
                                backgroundColor: "rgba(0,0,0,0.3)",
                                border: "1px solid rgba(255,255,255,0.15)",
                                borderRadius: "6px",
                                color: "#fff",
                                textAlign: "right"
                              }}
                            />
                          </div>
                          {/* Sale Price Input */}
                          <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Venta: Q</span>
                            <input
                              type="number"
                              value={item.price !== undefined ? item.price : ""}
                              placeholder="0.00"
                              onChange={(e) => {
                                const val = e.target.value;
                                setCurrentBudget(prev => {
                                  const servicesCopy = [...prev.services];
                                  servicesCopy[idx] = { ...servicesCopy[idx], price: val === "" ? "" : parseFloat(val) };
                                  return { ...prev, services: servicesCopy };
                                });
                              }}
                              style={{
                                width: "70px",
                                height: "28px",
                                padding: "2px 6px",
                                fontSize: "0.85rem",
                                backgroundColor: "rgba(0,0,0,0.3)",
                                border: "1px solid rgba(255,255,255,0.15)",
                                borderRadius: "6px",
                                color: "#fff",
                                textAlign: "right"
                              }}
                            />
                          </div>
                          <button type="button" onClick={() => deleteServiceItem(idx)} style={styles.btnDeleteBudget}>&times;</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 📸 Fotos de Diagnóstico */}
              <div style={styles.budgetSection}>
                <h3 style={styles.budgetSecTitle}>📸 Fotos de Diagnóstico (Opcional)</h3>
                <div style={styles.photoUploadContainer}>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files);
                      files.forEach((file) => {
                        const reader = new FileReader();
                        reader.onloadend = () => {
                          const img = new Image();
                          img.src = reader.result;
                          img.onload = () => {
                            const canvas = document.createElement("canvas");
                            const max_size = 600;
                            let width = img.width;
                            let height = img.height;
                            if (width > height) {
                              if (width > max_size) {
                                height *= max_size / width;
                                width = max_size;
                              }
                            } else {
                              if (height > max_size) {
                                width *= max_size / height;
                                height = max_size;
                              }
                            }
                            canvas.width = width;
                            canvas.height = height;
                            const ctx = canvas.getContext("2d");
                            ctx.drawImage(img, 0, 0, width, height);
                            const compressedBase64 = canvas.toDataURL("image/jpeg", 0.7);
                            setDiagnosticPhotos((prev) => [...prev, { base64: compressedBase64, comment: "" }]);
                          };
                        };
                        reader.readAsDataURL(file);
                      });
                    }}
                    style={{ display: "none" }}
                    id="diag-photos-input"
                  />
                  <label htmlFor="diag-photos-input" className="btn btn-ghost" style={styles.photoUploadLabel}>
                    📸 Subir Fotos de Diagnóstico
                  </label>
                  {diagnosticPhotos.length > 0 && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "10px", marginTop: "8px" }}>
                      {diagnosticPhotos.map((f, i) => (
                        <div key={i} style={{ display: "flex", flexDirection: "column", gap: "4px", background: "rgba(255,255,255,0.05)", padding: "6px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.1)", position: "relative" }}>
                          <div style={{ position: "relative", width: "100%", height: "80px" }}>
                            <img src={f.base64} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "4px" }} />
                            <button type="button" onClick={() => setDiagnosticPhotos((prev) => prev.filter((_, idx) => idx !== i))} style={styles.previewRemoveBtn}>
                              &times;
                            </button>
                          </div>
                          <input
                            type="text"
                            placeholder="Comentario..."
                            value={f.comment || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDiagnosticPhotos((prev) => prev.map((imgObj, idx) => idx === i ? { ...imgObj, comment: val } : imgObj));
                            }}
                            style={{
                              width: "100%",
                              background: "rgba(0,0,0,0.4)",
                              border: "1px solid rgba(255,255,255,0.15)",
                              borderRadius: "4px",
                              color: "#fff",
                              fontSize: "10px",
                              padding: "4px 6px",
                              outline: "none",
                              boxSizing: "border-box"
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Descuento a Discreción y Comisión del Cajero (Solo para Admin / Cajero) */}
            {!isWorker && (
              <>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "10px 0", borderTop: "1px dashed rgba(255,255,255,0.1)" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <label style={{ ...styles.label, margin: 0, fontWeight: "bold", color: "#fff" }}>
                      🎟️ Descuento a Discreción (Opcional):
                    </label>
                    <div style={{ display: "flex", gap: "4px", backgroundColor: "rgba(255,255,255,0.06)", padding: "3px", borderRadius: "8px" }}>
                      <button
                        type="button"
                        onClick={() => setDiscountType("percent")}
                        style={{
                          padding: "4px 12px",
                          borderRadius: "6px",
                          border: "none",
                          backgroundColor: discountType === "percent" ? "var(--color-primary)" : "transparent",
                          color: discountType === "percent" ? "#fff" : "var(--text-muted)",
                          fontWeight: "bold",
                          fontSize: "0.8rem",
                          cursor: "pointer"
                        }}
                      >
                        % Porcentaje
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscountType("fixed")}
                        style={{
                          padding: "4px 12px",
                          borderRadius: "6px",
                          border: "none",
                          backgroundColor: discountType === "fixed" ? "var(--color-primary)" : "transparent",
                          color: discountType === "fixed" ? "#fff" : "var(--text-muted)",
                          fontWeight: "bold",
                          fontSize: "0.8rem",
                          cursor: "pointer"
                        }}
                      >
                        Q Quetzales
                      </button>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "8px" }}>
                    <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                      {discountType === "percent" ? "Monto (%) :" : "Monto en Q :"}
                    </span>
                    <input
                      type="number"
                      placeholder="0"
                      className="input-field"
                      value={inputDiscount}
                      onChange={(e) => setInputDiscount(e.target.value)}
                      style={{ width: "110px", textAlign: "right", fontWeight: "bold" }}
                      min="0"
                    />
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 0", borderTop: "1px dashed rgba(255,255,255,0.1)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    id="modalCajeroComision"
                    checked={budgetCajeroComisionApplies}
                    onChange={(e) => setBudgetCajeroComisionApplies(e.target.checked)}
                    style={{ width: "16px", height: "16px", accentColor: "var(--color-primary)", cursor: "pointer" }}
                  />
                  <label htmlFor="modalCajeroComision" style={{ ...styles.label, margin: 0, cursor: "pointer", fontSize: "0.85rem" }}>
                    Aplicar Comisión del Cajero sobre Mano de Obra
                  </label>
                </div>
              </>
            )}

            {/* 📝 Notas técnicas / comentarios personalizados del presupuesto */}
            <div style={{ width: "100%", textAlign: "left", backgroundColor: "rgba(245, 158, 11, 0.06)", border: "1px solid rgba(245, 158, 11, 0.3)", borderRadius: "10px", padding: "12px", marginTop: "12px", boxSizing: "border-box" }}>
              <label htmlFor="notas-presupuesto-editor" style={{ display: "block", fontSize: "0.85rem", fontWeight: 700, color: "#fbbf24", marginBottom: "6px" }}>
                📝 Notas técnicas y comentarios del presupuesto
              </label>
              <textarea
                id="notas-presupuesto-editor"
                className="input-field"
                rows={3}
                placeholder="Ej. El precio del repuesto puede variar según el proveedor. No incluye alineación. Garantía de 3 meses en mano de obra..."
                value={budgetNotas}
                onChange={(e) => setBudgetNotas(e.target.value)}
                style={{ width: "100%", resize: "vertical", minHeight: "70px", fontSize: "0.9rem", boxSizing: "border-box" }}
              />
              <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                Se guardan al presionar "Guardar Presupuesto" y aparecen al final del presupuesto en PDF / WhatsApp.
              </span>
            </div>

            {/* Total Summary */}
            <div style={styles.modalSummary}>
              {!isWorker ? (() => {
                const subTotal = ((currentBudget.labor || []).reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0)) +
                                 ((currentBudget.parts || []).reduce((sum, item) => sum + (item.qty * (parseFloat(item.salePrice) || 0)), 0)) +
                                 ((currentBudget.insumos || []).reduce((sum, item) => sum + (item.qty * (parseFloat(item.salePrice) || 0)), 0)) +
                                 ((currentBudget.tools || []).reduce((sum, item) => sum + (item.qty * (parseFloat(item.price) || 0)), 0)) +
                                 ((currentBudget.services || []).reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0));
                
                const rawVal = parseFloat(inputDiscount) || 0;
                let discountAmount = 0;
                let discountLabelText = "";

                if (discountType === "fixed" && rawVal > 0) {
                  discountAmount = Math.min(subTotal, rawVal);
                  discountLabelText = `Descuento Especial (-Q${formatNumero(discountAmount)})`;
                } else if (discountType === "percent" && rawVal > 0) {
                  discountAmount = subTotal * (rawVal / 100);
                  discountLabelText = `Descuento (${rawVal}%)`;
                }

                const finalTotal = Math.max(0, subTotal - discountAmount);

                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "15px", marginBottom: "15px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: "var(--text-muted)" }}>
                      <span>Subtotal:</span>
                      <span>{formatMoney(subTotal)}</span>
                    </div>
                    {discountAmount > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: "var(--color-danger)", fontWeight: "bold" }}>
                        <span>{discountLabelText}:</span>
                        <span>-{formatMoney(discountAmount)}</span>
                      </div>
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.1rem", fontWeight: "800", color: "#fff", paddingTop: "5px" }}>
                      <span>Total Neto Estimado:</span>
                      <span style={{ color: "var(--color-primary)", fontSize: "1.2rem", fontWeight: "800" }}>
                        {formatMoney(finalTotal)}
                      </span>
                    </div>
                  </div>
                );
              })() : (
                <div style={{ padding: "10px 0", borderTop: "1px solid rgba(255,255,255,0.1)", marginBottom: "15px", color: "var(--text-muted)", fontSize: "0.85rem", textAlign: "center" }}>
                  <span>🔒 Precios e importes totales visibles únicamente para personal administrativo.</span>
                </div>
              )}
              
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setBudgetModalOrder(null)}>
                  Cancelar
                </button>
                <button type="button" className="btn btn-primary" onClick={guardarPresupuesto}>
                  Guardar Presupuesto
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showMissingCostsPanel && createPortal(
        <div style={styles.modalOverlay} onClick={() => setShowMissingCostsPanel(false)}>
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "760px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ ...styles.modalHeader, display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "15px" }}>
              <div>
                <h2 style={{ fontSize: "1.3rem", fontWeight: "800", color: "#fff" }}>🔔 Trabajos externos sin costo</h2>
                <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "2px" }}>
                  Registra cuánto cobró el proveedor para que la utilidad y los pagos a proveedores queden correctos.
                </p>
              </div>
              <button type="button" onClick={() => setShowMissingCostsPanel(false)} style={styles.btnDeleteBudget}>&times;</button>
            </div>
            {missingExternalCosts.length === 0 ? (
              <div style={{ padding: "30px", textAlign: "center", color: "#34d399", fontWeight: 700 }}>
                ✅ Todos los trabajos externos tienen su costo registrado.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxHeight: "65vh", overflowY: "auto", paddingRight: "4px" }}>
                {missingExternalCosts.map(({ order, idx, service }) => {
                  const key = `${order.id}_${idx}`;
                  const draft = missingCostDrafts[key] || { costo: "", proveedor: service.proveedor || "" };
                  const setDraft = (patch) => setMissingCostDrafts(prev => ({ ...prev, [key]: { ...draft, ...patch } }));
                  return (
                    <div key={key} style={{ padding: "12px", borderRadius: "10px", border: "1px solid rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.06)", display: "flex", flexDirection: "column", gap: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                        <strong style={{ color: "#fff" }}>{service.desc || "Trabajo externo"}</strong>
                        <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          Orden {order.placa} · {order.cliente} · {order.estado} · Venta: {formatMoney(parseFloat(service.price) || 0)}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                        <input
                          className="input-field"
                          placeholder="Proveedor"
                          list="taller-proveedores-externos-panel"
                          value={draft.proveedor}
                          onChange={(e) => setDraft({ proveedor: e.target.value })}
                          style={{ flex: 2, minWidth: "150px" }}
                        />
                        <input
                          className="input-field"
                          type="number"
                          min="0"
                          placeholder="Costo Q"
                          value={draft.costo}
                          onChange={(e) => setDraft({ costo: e.target.value })}
                          style={{ flex: 1, minWidth: "100px" }}
                        />
                        <button type="button" className="btn btn-primary" onClick={() => saveExternalServiceCost(order.id, idx, { costo: draft.costo, proveedor: draft.proveedor, sinCosto: false })} style={{ height: "42px", padding: "0 14px" }}>
                          Guardar
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={() => saveExternalServiceCost(order.id, idx, { costo: 0, proveedor: draft.proveedor, sinCosto: true })} style={{ height: "42px", padding: "0 12px", fontSize: "0.8rem" }} title="Este servicio no tiene costo para el taller">
                          Sin costo
                        </button>
                      </div>
                    </div>
                  );
                })}
                <datalist id="taller-proveedores-externos-panel">
                  {[...new Set((ordenes || []).flatMap(o => (o?.presupuesto?.services || []).map(s => String(s?.proveedor || "").trim())).filter(Boolean))].map(p => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {quickAddOrder && createPortal(
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "500px" }}>
            <div style={{ ...styles.modalHeader, display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "15px" }}>
              <div>
                <h2 style={{ fontSize: "1.3rem", fontWeight: "800", color: "#fff" }}>
                  ⚙️ Cargar Repuesto, Insumo o Trabajo Externo
                </h2>
                <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "2px" }}>
                  Orden #{quickAddOrder.id} - Placa {quickAddOrder.placa} ({quickAddOrder.cliente})
                </p>
              </div>
              <button 
                onClick={() => {
                  setQuickAddOrder(null);
                  setQuickDesc("");
                  setQuickQty("1");
                  setQuickCost("");
                  setQuickPrice("");
                  setQuickSuggestions([]);
                  setQuickShowSuggestions(false);
                }} 
                style={{ background: "none", border: "none", color: "#fff", fontSize: "1.5rem", cursor: "pointer", padding: 0 }}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleQuickAddSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Tipo de Carga *</label>
                <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickType("part");
                      setQuickDesc("");
                      setQuickSuggestions([]);
                      setQuickShowSuggestions(false);
                    }}
                    className={`btn ${quickType === "part" ? "btn-primary" : "btn-ghost"}`}
                    style={{ flex: 1, padding: "8px 0", fontSize: "0.85rem" }}
                  >
                    ⚙️ Repuesto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickType("insumo");
                      setQuickDesc("");
                      setQuickSuggestions([]);
                      setQuickShowSuggestions(false);
                    }}
                    className={`btn ${quickType === "insumo" ? "btn-primary" : "btn-ghost"}`}
                    style={{ flex: 1, padding: "8px 0", fontSize: "0.85rem" }}
                  >
                    🧪 Insumo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickType("service");
                      setQuickDesc("");
                      setQuickSuggestions([]);
                      setQuickShowSuggestions(false);
                    }}
                    className={`btn ${quickType === "service" ? "btn-primary" : "btn-ghost"}`}
                    style={{ flex: 1, padding: "8px 0", fontSize: "0.85rem" }}
                  >
                    🛠️ Trabajo Externo
                  </button>
                </div>
              </div>

              {quickType === "service" && carwashPresets && carwashPresets.length > 0 && (
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Cargar Servicio de Carwash</label>
                  <select
                    className="input-field"
                    onChange={(e) => {
                      const selectedVal = e.target.value;
                      if (selectedVal) {
                        const preset = carwashPresets.find(p => p.tipo === selectedVal);
                        if (preset) {
                          setQuickDesc(`Carwash: ${preset.tipo}`);
                          setQuickCost("0");
                          setQuickPrice(preset.precio.toString());
                        }
                      }
                      e.target.value = "";
                    }}
                    style={{ width: "100%", boxSizing: "border-box" }}
                    defaultValue=""
                  >
                    <option value="" disabled>-- Selecciona un Servicio de Carwash --</option>
                    {carwashPresets.map((p, idx) => (
                      <option key={idx} value={p.tipo}>
                        🧼 {p.tipo} (Q{formatNumero(p.precio)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ ...styles.inputGroup, position: "relative" }}>
                <label style={styles.label}>Descripción / Nombre *</label>
                <input
                  type="text"
                  required
                  placeholder={quickType === "part" ? "Ej. Pastillas de freno delanteras" : quickType === "insumo" ? "Ej. Silicona gris" : "Ej. Torno de culata"}
                  className="input-field"
                  value={quickDesc}
                  onChange={(e) => handleQuickDescChange(e.target.value)}
                  style={{ width: "100%", boxSizing: "border-box" }}
                />
                {quickShowSuggestions && quickSuggestions.length > 0 && (
                  <ul className="suggestions-list" style={{ position: "absolute", zIndex: 10, width: "100%", backgroundColor: "var(--bg-surface)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "4px", padding: "4px 0", listStyle: "none", margin: "4px 0 0 0" }}>
                    {quickSuggestions.map((item, idx) => (
                      <li 
                        key={idx} 
                        className="suggestion-item"
                        onMouseDown={() => selectQuickSuggestion(item)}
                        style={{ padding: "8px 12px", cursor: "pointer", color: "#fff" }}
                      >
                        <strong>{item.name}</strong> {item.brand ? `(${item.brand})` : ""} - Stock: {item.quantity} - {formatMoney(item.salePrice)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {quickType === "service" && (
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Proveedor / Taller externo</label>
                  <input
                    type="text"
                    placeholder="Ej. Tornos Hernández"
                    className="input-field"
                    list="taller-proveedores-externos-quick"
                    value={quickProveedor}
                    onChange={(e) => setQuickProveedor(e.target.value)}
                    style={{ width: "100%", boxSizing: "border-box" }}
                  />
                  <datalist id="taller-proveedores-externos-quick">
                    {[...new Set((ordenes || []).flatMap(o => (o?.presupuesto?.services || []).map(s => String(s?.proveedor || "").trim())).filter(Boolean))].map(p => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
              )}

              {quickType !== "service" && (
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Cantidad *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    className="input-field"
                    value={quickQty}
                    onChange={(e) => setQuickQty(e.target.value)}
                    style={{ width: "100%", boxSizing: "border-box" }}
                  />
                </div>
              )}

              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Precio Costo (Compra)</label>
                  <input
                    type="text"
                    placeholder="Q0.00"
                    className="input-field"
                    value={quickCost}
                    onChange={(e) => setQuickCost(e.target.value)}
                    style={{ width: "100%", boxSizing: "border-box" }}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Precio Venta *</label>
                  <input
                    type="text"
                    required
                    placeholder="Q0.00"
                    className="input-field"
                    value={quickPrice}
                    onChange={(e) => setQuickPrice(e.target.value)}
                    style={{ width: "100%", boxSizing: "border-box" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
                <button 
                  type="button" 
                  className="btn btn-ghost" 
                  onClick={() => {
                    setQuickAddOrder(null);
                    setQuickDesc("");
                    setQuickQty("1");
                    setQuickCost("");
                    setQuickPrice("");
                    setQuickSuggestions([]);
                    setQuickShowSuggestions(false);
                  }}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  ⚡ Cargar Inmediatamente
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {presupuestoFormalOrder && createPortal(
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "650px" }}>
            <div style={{ ...styles.modalHeader, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h2 style={{ fontSize: "1.4rem", fontWeight: "800", color: "#fff" }}>
                  📋 Presupuesto de Servicio
                </h2>
                <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "2px" }}>
                  Formalizado para el Cliente
                </p>
              </div>
              <button 
                onClick={() => setPresupuestoFormalOrder(null)} 
                style={{ background: "none", border: "none", color: "#fff", fontSize: "1.5rem", cursor: "pointer", padding: 0 }}
              >
                &times;
              </button>
            </div>

            <div style={{ ...styles.modalBody, padding: "10px" }}>
              {/* Logo / Header Membrete */}
              <div style={{ borderBottom: "1px dashed rgba(255,255,255,0.1)", paddingBottom: "15px", marginBottom: "15px" }}>
                <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", color: "var(--color-primary)", margin: 0 }}>
                  LOS PITS AUTO CENTER
                </h1>
                <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "2px" }}>
                  Taller de Mecánica & Carwash Premium
                </p>
              </div>

              {/* metadata client */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "15px", fontSize: "0.85rem", backgroundColor: "rgba(255,255,255,0.02)", padding: "12px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.04)" }}>
                <div>
                  <p style={{ color: "var(--text-muted)", fontWeight: "bold" }}>FECHA (impresión):</p>
                  <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                    <input
                      type="date"
                      id="presupuesto-fecha-impresion"
                      className="input-field"
                      value={presupuestoFechaImpresion}
                      onChange={(e) => setPresupuestoFechaImpresion(e.target.value || fechaLocalHoyISO())}
                      style={{ padding: "6px 8px", fontSize: "0.85rem", maxWidth: "160px" }}
                      title="Fecha que saldrá en el presupuesto impreso"
                    />
                    {presupuestoFechaImpresion !== fechaLocalHoyISO() && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setPresupuestoFechaImpresion(fechaLocalHoyISO())}
                        style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                      >
                        Hoy
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <p style={{ color: "var(--text-muted)", fontWeight: "bold" }}>CLIENTE:</p>
                  <p style={{ color: "#fff" }}>{presupuestoFormalOrder.cliente}</p>
                  {presupuestoFormalOrder.telefono && <p style={{ color: "var(--text-muted)" }}>Tel: {presupuestoFormalOrder.telefono}</p>}
                </div>
                <div>
                  <p style={{ color: "var(--text-muted)", fontWeight: "bold" }}>VEHÍCULO:</p>
                  <p style={{ color: "#fff" }}>{presupuestoFormalOrder.marca} {presupuestoFormalOrder.linea} ({presupuestoFormalOrder.placa})</p>
                  <p style={{ color: "var(--text-muted)" }}>
                    Color: {presupuestoFormalOrder.color || "N/A"} | Año: {presupuestoFormalOrder.anio || "N/A"}
                  </p>
                </div>
              </div>

              {/* Items List */}
              <div style={{ display: "flex", flexDirection: "column", gap: "15px", marginTop: "20px" }}>
                {/* 1. Labor */}
                {presupuestoFormalOrder.presupuesto?.labor && presupuestoFormalOrder.presupuesto.labor.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: "0.9rem", color: "var(--color-primary)", borderBottom: "1px solid rgba(59, 130, 246, 0.2)", paddingBottom: "4px", marginBottom: "8px" }}>
                      🛠️ Mano de Obra y Servicios Taller
                    </h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {presupuestoFormalOrder.presupuesto.labor.map((item, idx) => (
                        <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                          <span style={{ color: "#fff" }}>{item.desc}</span>
                          <span style={{ color: "#fff", fontWeight: "bold" }}>{formatMoney(item.price)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. Parts */}
                {presupuestoFormalOrder.presupuesto?.parts && presupuestoFormalOrder.presupuesto.parts.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: "0.9rem", color: "var(--color-secondary)", borderBottom: "1px solid rgba(168, 85, 247, 0.2)", paddingBottom: "4px", marginBottom: "8px" }}>
                      ⚙️ Repuestos y Materiales
                    </h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {presupuestoFormalOrder.presupuesto.parts.map((item, idx) => (
                        <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                          <span style={{ color: "#fff" }}>
                            <strong>{item.qty}x</strong> {item.desc} {item.brand ? `(${item.brand}) ` : ""}{item.presentation ? ` - Presentación: ${item.presentation} ` : ""}<span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>(c/u {formatMoney(item.salePrice)})</span>
                          </span>
                          <span style={{ color: "#fff", fontWeight: "bold" }}>
                            {formatMoney(item.qty * item.salePrice)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                 {/* 3. Services */}
                {presupuestoFormalOrder.presupuesto?.services && presupuestoFormalOrder.presupuesto.services.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: "0.9rem", color: "var(--color-info)", borderBottom: "1px solid rgba(6, 182, 212, 0.2)", paddingBottom: "4px", marginBottom: "8px" }}>
                      💼 Servicios Externos / Otros
                    </h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {presupuestoFormalOrder.presupuesto.services.map((item, idx) => (
                        <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                          <span style={{ color: "#fff" }}>{item.desc}</span>
                          <span style={{ color: "#fff", fontWeight: "bold" }}>{formatMoney(item.price)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3b. Insumos */}
                {presupuestoFormalOrder.presupuesto?.insumos && presupuestoFormalOrder.presupuesto.insumos.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: "0.9rem", color: "var(--color-warning)", borderBottom: "1px solid rgba(245, 158, 11, 0.2)", paddingBottom: "4px", marginBottom: "8px" }}>
                      🧪 Insumos Utilizados
                    </h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {presupuestoFormalOrder.presupuesto.insumos.map((item, idx) => (
                        <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                          <span style={{ color: "#fff" }}>
                            <strong>{item.qty}x</strong> {item.desc}
                          </span>
                          <span style={{ color: "#fff", fontWeight: "bold" }}>{formatMoney(item.qty * item.salePrice)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3c. Tools */}
                {presupuestoFormalOrder.presupuesto?.tools && presupuestoFormalOrder.presupuesto.tools.length > 0 && (
                  <div>
                    <h3 style={{ fontSize: "0.9rem", color: "var(--color-primary)", borderBottom: "1px solid rgba(59, 130, 246, 0.2)", paddingBottom: "4px", marginBottom: "8px" }}>
                      🧰 Herramienta Especial
                    </h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {presupuestoFormalOrder.presupuesto.tools.map((item, idx) => (
                        <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                          <span style={{ color: "#fff" }}>
                            <strong>{item.qty}x</strong> {item.desc}
                          </span>
                          <span style={{ color: "#fff", fontWeight: "bold" }}>{formatMoney(item.qty * item.price)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. Diagnostic Photos */}
                {presupuestoFormalOrder.fotosDiagnostico && presupuestoFormalOrder.fotosDiagnostico.length > 0 && (
                  <div style={{ marginTop: "15px" }}>
                    <h3 style={{ fontSize: "0.9rem", color: "var(--color-primary)", borderBottom: "1px solid rgba(234, 179, 8, 0.2)", paddingBottom: "4px", marginBottom: "8px" }}>
                      📸 Fotos de Diagnóstico
                    </h3>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: "10px" }}>
                      {presupuestoFormalOrder.fotosDiagnostico.map((foto, idx) => {
                        const base64 = typeof foto === 'string' ? foto : foto.base64;
                        const comment = typeof foto === 'object' && foto ? foto.comment : '';
                        return (
                          <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "4px", background: "rgba(255,255,255,0.05)", padding: "6px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.1)" }}>
                            <img 
                              src={base64} 
                              alt={`Foto ${idx+1}`} 
                              style={{ width: "100%", height: "90px", objectFit: "cover", borderRadius: "4px", cursor: "pointer" }} 
                              onClick={() => setSelectedFullPhoto(base64)} 
                            />
                            {comment && (
                              <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", wordBreak: "break-word", marginTop: "2px" }}>
                                {comment}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Total / Actions */}
            <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "15px", marginTop: "10px", display: "flex", flexDirection: "column", gap: "10px" }}>
              {(() => {
                const discountType = presupuestoFormalOrder.presupuesto?.discountType || "percent";
                const discountPct = Number(presupuestoFormalOrder.presupuesto?.discount || 0);
                const discountFixed = Number(presupuestoFormalOrder.presupuesto?.discountFixed || 0);

                const totalLabor = presupuestoFormalOrder.presupuesto?.labor?.reduce((sum, item) => sum + Number(item.price || 0), 0) || 0;
                const totalParts = presupuestoFormalOrder.presupuesto?.parts?.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.salePrice || 0)), 0) || 0;
                const totalInsumos = presupuestoFormalOrder.presupuesto?.insumos?.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.salePrice || 0)), 0) || 0;
                const totalTools = presupuestoFormalOrder.presupuesto?.tools?.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.price || 0)), 0) || 0;
                const totalServices = presupuestoFormalOrder.presupuesto?.services?.reduce((sum, item) => sum + Number(item.price || 0), 0) || 0;
                const subTotal = Number(totalLabor) + Number(totalParts) + Number(totalInsumos) + Number(totalTools) + Number(totalServices);

                let discountAmount = 0;
                let labelText = "";

                if (discountType === "fixed" && discountFixed > 0) {
                  discountAmount = Math.min(subTotal, discountFixed);
                  labelText = `Descuento Especial (-Q${formatNumero(discountAmount)})`;
                } else if (discountPct > 0) {
                  discountAmount = subTotal * (discountPct / 100);
                  labelText = `Descuento (${discountPct}%)`;
                }

                if (discountAmount > 0) {
                  return (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: "var(--text-muted)" }}>
                        <span>Subtotal:</span>
                        <span>{formatMoney(subTotal)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", color: "var(--color-danger)", fontWeight: "bold" }}>
                        <span>{labelText}:</span>
                        <span>-{formatMoney(discountAmount)}</span>
                      </div>
                    </>
                  );
                }
                return null;
              })()}
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.1rem", fontWeight: "800", color: "#fff" }}>
                <span>Total Estimado:</span>
                <span style={{ color: "var(--color-primary)", fontSize: "1.2rem", fontWeight: "900" }}>
                  {(() => {
                    const discountType = presupuestoFormalOrder.presupuesto?.discountType || "percent";
                    const discountPct = Number(presupuestoFormalOrder.presupuesto?.discount || 0);
                    const discountFixed = Number(presupuestoFormalOrder.presupuesto?.discountFixed || 0);

                    const totalLabor = presupuestoFormalOrder.presupuesto?.labor?.reduce((sum, item) => sum + Number(item.price || 0), 0) || 0;
                    const totalParts = presupuestoFormalOrder.presupuesto?.parts?.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.salePrice || 0)), 0) || 0;
                    const totalInsumos = presupuestoFormalOrder.presupuesto?.insumos?.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.salePrice || 0)), 0) || 0;
                    const totalTools = presupuestoFormalOrder.presupuesto?.tools?.reduce((sum, item) => sum + (Number(item.qty || 0) * Number(item.price || 0)), 0) || 0;
                    const totalServices = presupuestoFormalOrder.presupuesto?.services?.reduce((sum, item) => sum + Number(item.price || 0), 0) || 0;
                    const subTotal = Number(totalLabor) + Number(totalParts) + Number(totalInsumos) + Number(totalTools) + Number(totalServices);
                    
                    let discountAmount = 0;
                    if (discountType === "fixed" && discountFixed > 0) {
                      discountAmount = Math.min(subTotal, discountFixed);
                    } else if (discountPct > 0) {
                      discountAmount = subTotal * (discountPct / 100);
                    }
                    return formatMoney(Math.max(0, subTotal - discountAmount));
                  })()}
                </span>
              </div>

              {/* 📝 Notas personalizadas: se imprimen en la parte de abajo del presupuesto */}
              <div style={{ width: "100%", textAlign: "left", backgroundColor: "rgba(245, 158, 11, 0.06)", border: "1px solid rgba(245, 158, 11, 0.3)", borderRadius: "10px", padding: "12px" }}>
                <label htmlFor="notas-presupuesto" style={{ display: "block", fontSize: "0.85rem", fontWeight: 700, color: "#fbbf24", marginBottom: "6px" }}>
                  📝 Notas y aclaraciones del presupuesto
                </label>
                <textarea
                  id="notas-presupuesto"
                  className="input-field"
                  rows={3}
                  placeholder="Ej. El precio del repuesto puede variar según el proveedor. No incluye alineación. Garantía de 3 meses en mano de obra..."
                  value={presupuestoFormalOrder.notasPresupuesto || ""}
                  onChange={(e) => {
                    const texto = e.target.value;
                    setPresupuestoFormalOrder(prev => (prev ? { ...prev, notasPresupuesto: texto } : prev));
                  }}
                  onBlur={(e) => {
                    const texto = e.target.value;
                    const id = presupuestoFormalOrder.id;
                    setOrdenes(prev => (prev || []).map(x => String(x.id) === String(id)
                      ? ((x.notasPresupuesto || "") === texto ? x : { ...x, notasPresupuesto: texto, updatedAt: new Date().toISOString() })
                      : x));
                  }}
                  style={{ width: "100%", resize: "vertical", minHeight: "70px", fontSize: "0.9rem" }}
                />
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  Se guardan en la orden y aparecen al final del presupuesto en PDF / WhatsApp.
                </span>
              </div>
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap", alignItems: "center", width: "100%" }}>
                {!presupuestoFormalOrder.diagnosticoAutorizado && (
                  <div style={{
                    width: "100%",
                    padding: "10px 14px",
                    backgroundColor: "rgba(245, 158, 11, 0.08)",
                    border: "1px solid rgba(245, 158, 11, 0.25)",
                    borderRadius: "8px",
                    color: "var(--color-warning)",
                    fontSize: "0.82rem",
                    fontWeight: "600",
                    textAlign: "left",
                    marginBottom: "10px"
                  }}>
                    ⚠️ Este diagnóstico y presupuesto debe ser autorizado por el Jefe de Taller o Administrador antes de poder compartirse con el cliente.
                  </div>
                )}

                <button type="button" className="btn btn-ghost" onClick={() => setPresupuestoFormalOrder(null)}>
                  Cerrar
                </button>

                {/* ❌ / ✂️ Respuesta del cliente disponible también desde el presupuesto formal */}
                {isManager && !presupuestoFormalOrder.reparacionNoAutorizada && presupuestoFormalOrder.estado !== "Entregado" &&
                  lineasDePresupuesto(presupuestoFormalOrder.presupuesto).length > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        const actual = ordenes.find(x => String(x.id) === String(presupuestoFormalOrder.id)) || presupuestoFormalOrder;
                        setPresupuestoFormalOrder(null);
                        setAutorizacionModal({ orden: actual, modo: "total" });
                      }}
                      style={{ border: "1px solid rgba(239,68,68,0.5)", background: "rgba(239,68,68,0.12)", color: "#f87171", fontWeight: 800 }}
                    >
                      ❌ Cliente no autoriza
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        const actual = ordenes.find(x => String(x.id) === String(presupuestoFormalOrder.id)) || presupuestoFormalOrder;
                        setPresupuestoFormalOrder(null);
                        setAutorizacionModal({ orden: actual, modo: "parcial" });
                      }}
                      style={{ border: "1px solid rgba(245,158,11,0.5)", background: "rgba(245,158,11,0.12)", color: "#fbbf24", fontWeight: 800 }}
                    >
                      ✂️ Autorización parcial
                    </button>
                  </>
                )}

                {!presupuestoFormalOrder.diagnosticoAutorizado && (usuarioActual?.rol === "admin" || usuarioActual?.rol === "jefe de taller") && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setOrdenes(prev => prev.map(o => o.id === presupuestoFormalOrder.id ? { ...o, diagnosticoAutorizado: true, updatedAt: new Date().toISOString() } : o));
                      setPresupuestoFormalOrder(prev => ({ ...prev, diagnosticoAutorizado: true, updatedAt: new Date().toISOString() }));
                      alert("Diagnóstico autorizado con éxito.");
                    }}
                    style={{
                      backgroundColor: "var(--color-success-glow)",
                      border: "1px solid var(--color-success)",
                      color: "var(--color-success)",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontWeight: "bold"
                    }}
                  >
                    ✅ Autorizar Diagnóstico
                  </button>
                )}
                
                {presupuestoFormalOrder.diagnosticoAutorizado && (
                  <>
                    <button 
                      type="button" 
                      className="btn btn-primary" 
                      onClick={() => exportarPresupuestoImagen({ ...presupuestoFormalOrder, _fechaImpresion: presupuestoFechaImpresion })}
                      style={{ display: "flex", alignItems: "center", gap: "6px" }}
                    >
                      📥 Descargar PDF
                    </button>

                    <button 
                      type="button" 
                      className="btn btn-secondary" 
                      onClick={async () => {
                        const cleanPhone = presupuestoFormalOrder.telefono ? presupuestoFormalOrder.telefono.replace(/\D/g, "") : "";
                        let phoneFormatted = cleanPhone;
                        if (cleanPhone.length === 8) {
                          phoneFormatted = "502" + cleanPhone;
                        }
                        
                        if (!phoneFormatted) {
                          alert("El cliente no tiene un número de teléfono válido registrado.");
                          return;
                        }
                        
                        const filename = `Presupuesto_${presupuestoFormalOrder.placa || "auto"}.pdf`;
                        try {
                          const pdf = await exportarPresupuestoImagen({ ...presupuestoFormalOrder, _fechaImpresion: presupuestoFechaImpresion }, true);
                          pdf.save(filename);
                          const text = `Estimado cliente, le comparto su presupuesto en PDF (se ha descargado automáticamente en su dispositivo como "${filename}"). Por favor, adjunte o arrastre el archivo a este chat para visualizarlo.`;
                          handleWhatsAppRedirect(phoneFormatted, text);
                        } catch (err) {
                          alert("Error al generar PDF: " + err.message);
                        }
                      }}
                      style={{ display: "flex", alignItems: "center", gap: "6px" }}
                    >
                      💬 Chat Directo Cliente
                    </button>

                    <button 
                      type="button" 
                      className="btn btn-secondary" 
                      onClick={async () => {
                        const filename = `Presupuesto_${presupuestoFormalOrder.placa || "auto"}.pdf`;
                        try {
                          const pdf = await exportarPresupuestoImagen({ ...presupuestoFormalOrder, _fechaImpresion: presupuestoFechaImpresion }, true);
                          const pdfBlob = pdf.output('blob');
                          const file = new File([pdfBlob], filename, { type: 'application/pdf' });
                          if (navigator.share) {
                            await navigator.share({
                              files: [file],
                              title: filename,
                              text: 'Presupuesto Los Pits Auto Center'
                            });
                          } else {
                            alert("Tu dispositivo o navegador no soporta el menú de compartir nativo. Usa la opción 'Chat Directo'.");
                          }
                        } catch (err) {
                          console.log("Error sharing budget:", err);
                        }
                      }}
                      style={{ display: "flex", alignItems: "center", gap: "6px" }}
                    >
                      📲 Compartir PDF (Móvil)
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {recepcionFormalOrder && createPortal(
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "700px" }}>
            <div style={{ ...styles.modalHeader, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h2 style={{ fontSize: "1.4rem", fontWeight: "800", color: "#fff" }}>
                  📋 Hoja de Recepción de Vehículo
                </h2>
                <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "2px" }}>
                  Inventario de Ingreso y Datos del Vehículo
                </p>
              </div>
              <button 
                onClick={() => setRecepcionFormalOrder(null)} 
                style={{ background: "none", border: "none", color: "#fff", fontSize: "1.5rem", cursor: "pointer", padding: 0 }}
              >
                &times;
              </button>
            </div>

            <div style={{ ...styles.modalBody, padding: "10px" }}>
              <div style={{ borderBottom: "1px dashed rgba(255,255,255,0.1)", paddingBottom: "15px", marginBottom: "15px" }}>
                <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", color: "var(--color-primary)", margin: 0 }}>
                  LOS PITS AUTO CENTER
                </h1>
                <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "2px" }}>
                  Taller de Mecánica & Carwash Premium
                </p>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px", fontSize: "0.85rem", backgroundColor: "rgba(255,255,255,0.02)", padding: "12px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.04)" }}>
                <div>
                  <p style={{ color: "var(--text-muted)", fontWeight: "bold" }}>CLIENTE:</p>
                  <p style={{ color: "#fff" }}>{recepcionFormalOrder.cliente}</p>
                  {recepcionFormalOrder.telefono && <p style={{ color: "var(--text-muted)" }}>Tel: {recepcionFormalOrder.telefono}</p>}
                  <p style={{ color: "var(--text-muted)" }}>Combustible: <strong style={{ color: "#fff" }}>{recepcionFormalOrder.combustible ?? 50}%</strong></p>
                </div>
                <div>
                  <p style={{ color: "var(--text-muted)", fontWeight: "bold" }}>VEHÍCULO:</p>
                  <p style={{ color: "#fff" }}>{recepcionFormalOrder.marca} {recepcionFormalOrder.linea} ({recepcionFormalOrder.placa})</p>
                  <p style={{ color: "var(--text-muted)" }}>
                    Color: {recepcionFormalOrder.color || "N/A"} | Año: {recepcionFormalOrder.anio || "N/A"}
                  </p>
                  <p style={{ color: "var(--text-muted)" }}>
                    Kilometraje: {recepcionFormalOrder.kilometraje ? parseInt(recepcionFormalOrder.kilometraje).toLocaleString() : "N/A"} | Chasis: {recepcionFormalOrder.chasis || "N/A"}
                  </p>
                </div>
              </div>

              <div style={{ marginTop: "15px", padding: "12px", backgroundColor: "rgba(255,255,255,0.01)", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.03)" }}>
                <p style={{ color: "var(--color-primary)", fontWeight: "bold", fontSize: "0.85rem", marginBottom: "6px" }}>⚠️ MOTIVO DE INGRESO:</p>
                <p style={{ color: "#fff", fontSize: "0.85rem", whiteSpace: "pre-line" }}>{recepcionFormalOrder.motivoIngreso || recepcionFormalOrder.trabajo}</p>
              </div>

              {recepcionFormalOrder.luces && recepcionFormalOrder.luces.length > 0 && (
                <div style={{ marginTop: "15px" }}>
                  <p style={{ color: "var(--color-warning)", fontWeight: "bold", fontSize: "0.85rem", marginBottom: "6px" }}>🚨 TESTIGOS ACTIVOS AL INGRESO:</p>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    {recepcionFormalOrder.luces.map((l, idx) => {
                      const lDef = warningLightsDef.find(item => item.id === l);
                      return (
                        <span key={idx} style={{ padding: "4px 8px", borderRadius: "6px", backgroundColor: "rgba(245, 158, 11, 0.1)", border: "1px solid rgba(245, 158, 11, 0.3)", color: "var(--color-warning)", fontSize: "0.75rem", fontWeight: "700" }}>
                          {lDef ? lDef.icon + " " + lDef.label : l}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ marginTop: "20px" }}>
                <p style={{ color: "var(--color-secondary)", fontWeight: "bold", fontSize: "0.85rem", marginBottom: "8px" }}>📋 INVENTARIO Y CHECKLIST DE RECEPCIÓN:</p>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem", textAlign: "left" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)", color: "var(--text-muted)" }}>
                        <th style={{ padding: "6px" }}>PUNTO DE INSPECCIÓN</th>
                        <th style={{ padding: "6px", textAlign: "center" }}>ESTADO</th>
                        <th style={{ padding: "6px" }}>OBSERVACIONES</th>
                      </tr>
                    </thead>
                    <tbody>
                      {defaultChecklistItems.map((item) => {
                        const currentVal = recepcionFormalOrder.checklist?.[item.id] || { status: "Bueno", note: "" };
                        const statusVal = typeof currentVal === "object" ? currentVal.status : currentVal;
                        const noteVal = typeof currentVal === "object" ? currentVal.note : "";
                        
                        let badgeColor = "var(--color-success)";
                        if (statusVal === "Regular") badgeColor = "var(--color-warning)";
                        if (statusVal === "Malo") badgeColor = "var(--color-danger)";
                        
                        return (
                          <tr key={item.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                            <td style={{ padding: "6px", color: "#fff", fontWeight: "600" }}>{item.label}</td>
                            <td style={{ padding: "6px", textAlign: "center" }}>
                              <span style={{ color: badgeColor, fontWeight: "bold" }}>{statusVal.toUpperCase()}</span>
                            </td>
                            <td style={{ padding: "6px", color: "var(--text-muted)" }}>{noteVal || "-"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {recepcionFormalOrder.fotos && recepcionFormalOrder.fotos.length > 0 && (
                <div style={{ marginTop: "20px" }}>
                  <p style={{ color: "var(--color-info)", fontWeight: "bold", fontSize: "0.85rem", marginBottom: "8px" }}>📸 FOTOS DE ESTADO (RECEPCIÓN):</p>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    {recepcionFormalOrder.fotos.map((foto, idx) => (
                      <div key={idx} style={{ borderRadius: "8px", overflow: "hidden", border: "1px solid rgba(255,255,255,0.05)" }}>
                        <img src={foto} alt={`Foto ${idx+1}`} style={{ width: "100%", height: "180px", objectFit: "cover", cursor: "pointer" }} onClick={() => setSelectedFullPhoto(foto)} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "15px", marginTop: "15px", display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-ghost" onClick={() => setRecepcionFormalOrder(null)}>
                Cerrar
              </button>

              <button 
                type="button" 
                className="btn btn-primary" 
                onClick={() => exportarRecepcionImagen(recepcionFormalOrder)}
                style={{ display: "flex", alignItems: "center", gap: "6px" }}
              >
                📥 Descargar PDF
              </button>

              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={async () => {
                  const cleanPhone = recepcionFormalOrder.telefono ? recepcionFormalOrder.telefono.replace(/\D/g, "") : "";
                  let phoneFormatted = cleanPhone;
                  if (cleanPhone.length === 8) {
                    phoneFormatted = "502" + cleanPhone;
                  }
                  
                  if (!phoneFormatted) {
                    alert("El cliente no tiene un número de teléfono válido registrado.");
                    return;
                  }
                  
                  const filename = `Recepcion_${recepcionFormalOrder.placa || "auto"}.pdf`;
                  try {
                    const pdf = await exportarRecepcionImagen(recepcionFormalOrder, true);
                    pdf.save(filename);
                    const text = `Estimado cliente, le comparto su comprobante de recepción en PDF (se ha descargado automáticamente en su dispositivo como "${filename}"). Por favor, adjunte o arrastre el archivo a este chat para visualizarlo.`;
                    handleWhatsAppRedirect(phoneFormatted, text);
                  } catch (err) {
                    alert("Error al generar PDF: " + err.message);
                  }
                }}
                style={{ display: "flex", alignItems: "center", gap: "6px" }}
              >
                💬 Chat Directo Cliente
              </button>

              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={async () => {
                  const filename = `Recepcion_${recepcionFormalOrder.placa || "auto"}.pdf`;
                  try {
                    const pdf = await exportarRecepcionImagen(recepcionFormalOrder, true);
                    const pdfBlob = pdf.output('blob');
                    const file = new File([pdfBlob], filename, { type: 'application/pdf' });
                    if (navigator.share) {
                      await navigator.share({
                        files: [file],
                        title: filename,
                        text: 'Comprobante de Recepción Los Pits Auto Center'
                      });
                    } else {
                      alert("Tu dispositivo o navegador no soporta el menú de compartir nativo. Usa la opción 'Chat Directo'.");
                    }
                  } catch (err) {
                    console.log("Error sharing reception:", err);
                  }
                }}
                style={{ display: "flex", alignItems: "center", gap: "6px" }}
              >
                📲 Compartir PDF (Móvil)
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {autorizacionModal && (
        <AutorizacionClienteModal
          orden={autorizacionModal.orden}
          modo={autorizacionModal.modo}
          anticipos={getOrderTotalAnticipos(autorizacionModal.orden)}
          onCancel={() => setAutorizacionModal(null)}
          onConfirm={confirmarAutorizacionCliente}
        />
      )}

      {checkoutOrder && createPortal(
        <div style={styles.modalOverlay} className="modal-overlay-centered">
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "500px" }}>
            <div style={styles.modalHeader}>
              <h2 style={{ fontSize: "1.4rem", fontWeight: "800", color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
                <Coins size={22} color="var(--color-primary)" /> Cobro y Facturación
              </h2>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "2px" }}>
                Orden de {checkoutOrder.cliente} | Vehículo: {formatVehicleText(checkoutOrder.vehiculo)}
              </p>
            </div>

            <form onSubmit={handleCheckoutSubmit} style={styles.form}>
              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>NIT Facturación</label>
                  <input
                    className="input-field"
                    value={checkoutNit}
                    onChange={(e) => setCheckoutNit(e.target.value)}
                    required
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 2 }}>
                  <label style={styles.label}>Nombre Facturación (Opcional)</label>
                  <input
                    className="input-field"
                    value={checkoutNombreFacturacion}
                    onChange={(e) => setCheckoutNombreFacturacion(e.target.value)}
                    placeholder="Dejar en blanco si no aplica"
                  />
                </div>
              </div>

              {(() => {
                const orderAnticiposTotal = getOrderTotalAnticipos(checkoutOrder);
                const amountDue = Math.max(0, (checkoutOrder.total || 0) - orderAnticiposTotal);

                return (
                  <div style={{
                    backgroundColor: "rgba(255, 255, 255, 0.02)",
                    padding: "15px",
                    borderRadius: "10px",
                    border: "1px solid rgba(255, 255, 255, 0.05)",
                    margin: "10px 0"
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                      <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>Total Presupuestado:</span>
                      <span style={{ color: "#fff", fontSize: "1rem", fontWeight: "700" }}>{formatMoney(checkoutOrder.total)}</span>
                    </div>

                    {orderAnticiposTotal > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                        <span style={{ color: "var(--color-success)", fontSize: "0.85rem", fontWeight: "600" }}>(-) Anticipos Ya Recibidos:</span>
                        <span style={{ color: "var(--color-success)", fontSize: "1rem", fontWeight: "800" }}>- {formatMoney(orderAnticiposTotal)}</span>
                      </div>
                    )}

                    <div style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderTop: orderAnticiposTotal > 0 ? "1px dashed rgba(255,255,255,0.15)" : "none",
                      paddingTop: orderAnticiposTotal > 0 ? "8px" : 0,
                      marginTop: orderAnticiposTotal > 0 ? "6px" : 0,
                      marginBottom: "12px"
                    }}>
                      <span style={{ color: orderAnticiposTotal > 0 ? "var(--color-warning)" : "var(--text-muted)", fontSize: "0.95rem", fontWeight: "800" }}>
                        {orderAnticiposTotal > 0 ? "Saldo Restante a Cobrar:" : "Total a Cobrar:"}
                      </span>
                      <span style={{ color: orderAnticiposTotal > 0 ? "var(--color-warning)" : "var(--color-primary)", fontSize: "1.25rem", fontWeight: "900" }}>
                        {formatMoney(amountDue)}
                      </span>
                    </div>

                    {amountDue === 0 ? (
                      <div style={{
                        padding: "10px 14px",
                        borderRadius: "8px",
                        backgroundColor: "rgba(16, 185, 129, 0.12)",
                        border: "1px solid rgba(16, 185, 129, 0.3)",
                        color: "var(--color-success)",
                        fontSize: "0.85rem",
                        fontWeight: "700",
                        textAlign: "center"
                      }}>
                        ✅ Esta orden está 100% pagada mediante anticipos previos. No hay saldo pendiente por cobrar.
                      </div>
                    ) : (
                      <>
                        <label style={{ ...styles.label, marginBottom: "8px" }}>Seleccionar Método(s) de Pago para Saldo:</label>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
                          {["efectivo", "transferencia", "cheque", "tarjeta", "credito"].map((method) => {
                            const isChecked = selectedPaymentMethods.includes(method);
                            return (
                              <label key={method} style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                cursor: "pointer",
                                fontSize: "0.82rem",
                                color: isChecked ? "#fff" : "var(--text-muted)",
                                fontWeight: isChecked ? "bold" : "normal",
                                backgroundColor: isChecked ? "rgba(59, 130, 246, 0.1)" : "rgba(255,255,255,0.02)",
                                padding: "8px",
                                borderRadius: "6px",
                                border: `1px solid ${isChecked ? "var(--color-primary)" : "rgba(255,255,255,0.05)"}`
                              }}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    if (isChecked) {
                                      setSelectedPaymentMethods(selectedPaymentMethods.filter(m => m !== method));
                                      setCheckoutPayments({ ...checkoutPayments, [method]: "" });
                                    } else {
                                      setSelectedPaymentMethods([...selectedPaymentMethods, method]);
                                    }
                                  }}
                                  style={{ cursor: "pointer" }}
                                />
                                {method.toUpperCase()}
                              </label>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {(() => {
                const orderAnticiposTotal = getOrderTotalAnticipos(checkoutOrder);
                const amountDue = Math.max(0, (checkoutOrder.total || 0) - orderAnticiposTotal);

                if (amountDue === 0 || selectedPaymentMethods.length <= 1) return null;

                return (
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Desglose de Montos para Saldo:</label>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {selectedPaymentMethods.map((method) => (
                        <div key={method} style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <span style={{ width: "110px", fontSize: "0.82rem", fontWeight: "bold", textTransform: "uppercase" }}>{method}:</span>
                          <input
                            type="number"
                            placeholder="Monto Q"
                            className="input-field"
                            value={checkoutPayments[method] || ""}
                            onChange={(e) => setCheckoutPayments({ ...checkoutPayments, [method]: e.target.value })}
                            min="0"
                            step="any"
                            required
                            style={{ flex: 1 }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const orderAnticiposTotal = getOrderTotalAnticipos(checkoutOrder);
                const amountDue = Math.max(0, (checkoutOrder.total || 0) - orderAnticiposTotal);

                if (amountDue === 0) return null;

                let sumPaid = 0;
                if (selectedPaymentMethods.length === 1) {
                  sumPaid = amountDue;
                } else {
                  selectedPaymentMethods.forEach(method => {
                    sumPaid += parseFloat(checkoutPayments[method] || 0);
                  });
                }
                const diff = amountDue - sumPaid;
                const isMatch = Math.abs(diff) < 0.01;
                return (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "10px", fontSize: "0.85rem" }}>
                    <span style={{ color: "var(--text-muted)" }}>Monto asignado al saldo:</span>
                    <strong style={{ color: isMatch ? "var(--color-success)" : "var(--color-danger)" }}>
                      {formatMoney(sumPaid)} ({isMatch ? "Coincide" : `Falta ${formatMoney(diff)}`})
                    </strong>
                  </div>
                );
              })()}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
                <button
                  type="button"
                  onClick={() => setCheckoutOrder(null)}
                  className="btn btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={
                  (() => {
                    const orderAnticiposTotal = getOrderTotalAnticipos(checkoutOrder);
                    const amountDue = Math.max(0, (checkoutOrder.total || 0) - orderAnticiposTotal);
                    if (amountDue === 0) return false;
                    let sumPaid = 0;
                    if (selectedPaymentMethods.length === 1) {
                      sumPaid = amountDue;
                    } else {
                      selectedPaymentMethods.forEach(method => {
                        sumPaid += parseFloat(checkoutPayments[method] || 0);
                      });
                    }
                    return Math.abs(sumPaid - amountDue) > 0.01;
                  })()
                }>
                  Confirmar Cobro
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {editingEntryOrder && createPortal(
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "600px" }}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>Editar Información de Ingreso</h3>
              <button onClick={() => setEditingEntryOrder(null)} style={styles.closeBtn}>
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={guardarEdicionIngreso} style={styles.form}>
              {/* Placa - Dedicated Full Width Row (First field) */}
              <div style={styles.inputGroup}>
                <label style={styles.label}>Placa *</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <select
                    className="input-field"
                    value={parsePlate(editingEntryOrder.placa || "").prefix}
                    onChange={(e) => {
                      const newPrefix = e.target.value;
                      const currentNumber = parsePlate(editingEntryOrder.placa || "").number;
                      if (newPrefix === "Extranjera") {
                        setEditingEntryOrder({ ...editingEntryOrder, placa: currentNumber });
                      } else {
                        setEditingEntryOrder({ ...editingEntryOrder, placa: `${newPrefix}-${currentNumber}` });
                      }
                    }}
                    style={{ width: "110px", padding: "4px 8px", cursor: "pointer" }}
                  >
                    <option value="P">P</option>
                    <option value="A">A</option>
                    <option value="MI">MI</option>
                    <option value="CD">CD</option>
                    <option value="C">C</option>
                    <option value="M">M</option>
                    <option value="DIS">DIS</option>
                    <option value="Extranjera">Extranjera</option>
                  </select>
                  <input
                    type="text"
                    required
                    className="input-field"
                    placeholder="123XYZ"
                    value={parsePlate(editingEntryOrder.placa || "").number}
                    onChange={(e) => {
                      const newNumber = e.target.value.toUpperCase();
                      const currentPrefix = parsePlate(editingEntryOrder.placa || "").prefix;
                      if (currentPrefix === "Extranjera") {
                        setEditingEntryOrder({ ...editingEntryOrder, placa: newNumber });
                      } else {
                        setEditingEntryOrder({ ...editingEntryOrder, placa: `${currentPrefix}-${newNumber}` });
                      }
                    }}
                    style={{ flex: 1, minWidth: 0, textTransform: "uppercase" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                <div style={{ ...styles.inputGroup, flex: 1.5 }}>
                  <label style={styles.label}>Cliente *</label>
                  <input
                    type="text"
                    required
                    className="input-field"
                    value={editingEntryOrder.cliente || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, cliente: e.target.value })}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Teléfono</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingEntryOrder.telefono || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, telefono: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>NIT</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingEntryOrder.nit || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, nit: e.target.value })}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 2 }}>
                  <label style={styles.label}>Nombre de Facturación</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingEntryOrder.nombreFacturacion || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, nombreFacturacion: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Chasis / VIN</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingEntryOrder.chasis || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, chasis: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>

              {renderGarantiaFields(
                editingEntryOrder.garantia ? { ...EMPTY_GARANTIA, ...editingEntryOrder.garantia, valor: String(editingEntryOrder.garantia.valor ?? ""), base: String(editingEntryOrder.garantia.base ?? "") } : EMPTY_GARANTIA,
                (ng) => setEditingEntryOrder(prev => ({ ...prev, garantia: ng })),
                editingEntryOrder.placa || "",
                editingEntryOrder.id
              )}

              <div style={{ display: "flex", gap: "12px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Marca *</label>
                  <input
                    type="text"
                    required
                    className="input-field"
                    value={editingEntryOrder.marca || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, marca: e.target.value })}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Línea *</label>
                  <input
                    type="text"
                    required
                    className="input-field"
                    value={editingEntryOrder.linea || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, linea: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Año</label>
                  <input
                    type="number"
                    className="input-field"
                    value={editingEntryOrder.anio || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, anio: e.target.value })}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Color</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingEntryOrder.color || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, color: e.target.value })}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Kilometraje</label>
                  <input
                    type="number"
                    className="input-field"
                    value={editingEntryOrder.kilometraje || ""}
                    onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, kilometraje: e.target.value })}
                  />
                </div>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Motivo(s) de Ingreso *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Cambio de Aceite / Revisión de Frenos"
                  className="input-field"
                  value={editingEntryOrder.motivoIngreso || ""}
                  onChange={(e) => setEditingEntryOrder({ ...editingEntryOrder, motivoIngreso: e.target.value })}
                />
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "2px" }}>
                  Separe múltiples motivos usando una barra diagonal " / " (Ej. Motivo 1 / Motivo 2)
                </span>
              </div>

              <div style={{ display: "flex", gap: "12px", marginTop: "12px" }}>
                <button
                  type="button"
                  onClick={() => setEditingEntryOrder(null)}
                  className="btn btn-secondary"
                  style={{ flex: 1 }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1, backgroundColor: "var(--color-primary)", borderColor: "var(--color-primary)" }}
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ADMIN EDIT BILLED ORDER MODAL */}
      {editingBilledOrder && createPortal(
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(0, 0, 0, 0.8)",
          backdropFilter: "blur(6px)",
          WebkitBackdropFilter: "blur(6px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 99999,
          padding: "20px"
        }}>
          <div className="glass-panel" style={{
            padding: "30px",
            borderRadius: "16px",
            width: "100%",
            maxWidth: "680px",
            maxHeight: "90vh",
            overflowY: "auto",
            textAlign: "left",
            boxShadow: "0 25px 50px rgba(0,0,0,0.7)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
            margin: "auto"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid rgba(255,255,255,0.08)", paddingBottom: "12px" }}>
              <div>
                <h3 style={{ fontSize: "1.3rem", fontWeight: "800", margin: 0, color: "#fff" }}>
                  ✏️ Editar Trabajo Facturado / Historial
                </h3>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.85rem", color: "var(--color-primary)", fontWeight: "600" }}>
                  Orden Taller #{editingBilledOrder.id} - Edición de Administrador
                </p>
              </div>
              <button 
                type="button"
                onClick={() => setEditingBilledOrder(null)}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={22} />
              </button>
            </div>

            <form onSubmit={(e) => {
              e.preventDefault();
              guardarBilledOrderEdit(editingBilledOrder);
            }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "16px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Nombre del Cliente:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledOrder.cliente || ""}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, cliente: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Teléfono:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledOrder.telefono || ""}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, telefono: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>NIT:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledOrder.nit || "C/F"}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, nit: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Nombre Facturación:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledOrder.nombreFacturacion || ""}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, nombreFacturacion: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px", marginBottom: "16px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Placa:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledOrder.placa || ""}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, placa: e.target.value.toUpperCase() })}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Marca:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledOrder.marca || ""}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, marca: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Línea / Modelo:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledOrder.linea || ""}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, linea: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ marginBottom: "16px", padding: "12px", background: "rgba(59, 130, 246, 0.06)", borderRadius: "10px", border: "1px solid rgba(59, 130, 246, 0.2)" }}>
                <label style={{ fontSize: "0.85rem", color: "#60a5fa", fontWeight: "700", display: "block", marginBottom: "6px" }}>
                  📅 Fecha del Presupuesto / Facturación:
                </label>
                <input
                  type="date"
                  className="input-field"
                  style={{ borderColor: "#3b82f6", color: "#fff", fontWeight: "600" }}
                  value={
                    editingBilledOrder.fechaInput !== undefined 
                      ? editingBilledOrder.fechaInput 
                      : (editingBilledOrder.fecha ? new Date(editingBilledOrder.fecha).toISOString().split("T")[0] : new Date().toISOString().split("T")[0])
                  }
                  onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, fechaInput: e.target.value })}
                  required
                />
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px", display: "block" }}>
                  ℹ️ Al cambiar la fecha, el ingreso y los gastos de repuestos/materiales asociados se contabilizarán en el mes de la nueva fecha seleccionada.
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px", marginBottom: "16px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Mecánico Asignado:</label>
                  <select
                    className="select-field"
                    value={editingBilledOrder.mecanico || ""}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, mecanico: e.target.value })}
                  >
                    <option value="">Sin mecánico</option>
                    {mecanicos.map((m, idx) => (
                      <option key={idx} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Total Cobrado (Q):</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="input-field"
                    value={editingBilledOrder.total || 0}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, total: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Estado del Trabajo:</label>
                  <select
                    className="select-field"
                    value={editingBilledOrder.estado || "Entregado"}
                    onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, estado: e.target.value })}
                  >
                    {[...getPasosActivos(workshopBranding, "taller"), ...(getPasosActivos(workshopBranding, "taller").includes(editingBilledOrder.estado || "Entregado") ? [] : [editingBilledOrder.estado])].filter(Boolean).map((st, idx) => (
                      <option key={idx} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: "20px" }}>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Motivo de Ingreso / Descripción:</label>
                <textarea
                  className="input-field"
                  rows="2"
                  value={editingBilledOrder.motivoIngreso || editingBilledOrder.trabajo || ""}
                  onChange={(e) => setEditingBilledOrder({ ...editingBilledOrder, motivoIngreso: e.target.value, trabajo: e.target.value })}
                />
              </div>

              <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => setEditingBilledOrder(null)}
                  className="btn btn-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ backgroundColor: "var(--color-success)", borderColor: "var(--color-success)", fontWeight: "800" }}
                >
                  💾 Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 📋 MODAL REVISIÓN ANTES DE ENTREGA (PRE-DELIVERY INSPECTION CHECKLIST) */}
      {revisionModalOrder && createPortal(
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "680px", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
            <div style={{ ...styles.modalHeader, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h3 style={{ ...styles.modalTitle, display: "flex", alignItems: "center", gap: "8px", color: "#f472b6" }}>
                  📋 Revisión Antes de Entrega (Check-list)
                </h3>
                <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "2px" }}>
                  {revisionModalOrder.marca} {revisionModalOrder.linea} ({revisionModalOrder.placa}) - Cliente: {revisionModalOrder.cliente}
                </p>
              </div>
              <button onClick={() => setRevisionModalOrder(null)} style={styles.closeBtn}>
                <X size={20} />
              </button>
            </div>

            <div style={{ ...styles.modalBody, flex: 1, overflowY: "auto", padding: "15px" }}>
              {/* Encabezado Responsable */}
              <div style={{
                backgroundColor: "rgba(236, 72, 153, 0.08)",
                border: "1px solid rgba(236, 72, 153, 0.25)",
                padding: "14px",
                borderRadius: "10px",
                marginBottom: "16px",
                display: "flex",
                flexDirection: "column",
                gap: "10px"
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <label style={{ fontSize: "0.85rem", fontWeight: "bold", color: "#fff" }}>
                    👤 Inspeccionado y Realizado Por * :
                  </label>
                  <button
                    type="button"
                    onClick={toggleSelectAllRevision}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "6px",
                      border: "1px solid var(--color-success)",
                      backgroundColor: "rgba(16, 185, 129, 0.15)",
                      color: "var(--color-success)",
                      fontWeight: "bold",
                      fontSize: "0.78rem",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px"
                    }}
                  >
                    <CheckCircle2 size={14} />
                    {Object.values(revisionData.items).every(v => v === true) ? "Desmarcar Todos" : "✅ Marcar Todos (100% Aprobado)"}
                  </button>
                </div>

                <input
                  type="text"
                  required
                  className="input-field"
                  placeholder="Escribe el nombre del técnico/inspector..."
                  value={revisionData.realizadoPor}
                  onChange={(e) => setRevisionData(prev => ({ ...prev, realizadoPor: e.target.value }))}
                  style={{ width: "100%", fontWeight: "bold" }}
                />
              </div>

              {/* Lista de Chequeo de 13 Puntos */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "10px", marginBottom: "16px" }}>
                {REVISION_ITEMS_DEF.map(def => {
                  const isChecked = !!revisionData.items[def.key];
                  return (
                    <div
                      key={def.key}
                      onClick={() => setRevisionData(prev => ({
                        ...prev,
                        items: {
                          ...prev.items,
                          [def.key]: !prev.items[def.key]
                        }
                      }))}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        backgroundColor: isChecked ? "rgba(16, 185, 129, 0.12)" : "rgba(255,255,255,0.03)",
                        border: isChecked ? "1px solid rgba(16, 185, 129, 0.4)" : "1px solid rgba(255,255,255,0.08)",
                        cursor: "pointer",
                        transition: "all 0.15s ease"
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        style={{ width: "18px", height: "18px", accentColor: "var(--color-success)", cursor: "pointer" }}
                      />
                      <span style={{ fontSize: "1.1rem" }}>{def.icon}</span>
                      <span style={{ fontSize: "0.82rem", color: isChecked ? "#fff" : "var(--text-muted)", fontWeight: isChecked ? "bold" : "normal", flex: 1 }}>
                        {def.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Observaciones */}
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <label style={{ fontSize: "0.85rem", fontWeight: "bold", color: "var(--text-muted)" }}>
                  📝 Observaciones de la Inspección (Opcional):
                </label>
                <textarea
                  className="input-field"
                  placeholder="Detalles adicionales o notas sobre la prueba en ruta..."
                  rows={2}
                  value={revisionData.observaciones}
                  onChange={(e) => setRevisionData(prev => ({ ...prev, observaciones: e.target.value }))}
                  style={{ width: "100%", resize: "vertical" }}
                />
              </div>
            </div>

            <div style={{ display: "flex", gap: "10px", padding: "15px", borderTop: "1px solid rgba(255,255,255,0.1)", justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setRevisionModalOrder(null)}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => guardarRevisionPreEntrega(true)}
                style={{ fontWeight: "bold" }}
              >
                🚀 Guardar y Avanzar a "Listo para Entrega"
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 💵 MODAL GESTIÓN DE ANTICIPOS Y RECIBOS DE CAJA */}
      {pagoProveedorTarget && budgetModalOrder && (currentBudget[pagoProveedorTarget.seccion] || [])[pagoProveedorTarget.idx] && (
        <PagoProveedorModal
          item={(currentBudget[pagoProveedorTarget.seccion] || [])[pagoProveedorTarget.idx]}
          seccion={pagoProveedorTarget.seccion}
          orden={budgetModalOrder}
          onConfirmar={registrarPagoProveedor}
          onClose={() => setPagoProveedorTarget(null)}
        />
      )}

      {anticipoModalOrder && createPortal(
        <div style={styles.modalOverlay} className="modal-overlay-centered">
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "820px", maxHeight: "92vh", display: "flex", flexDirection: "column" }}>
            {/* Header */}
            <div style={{ ...styles.modalHeader, display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "16px 20px" }}>
              <div>
                <h3 style={{ ...styles.modalTitle, display: "flex", alignItems: "center", gap: "8px", color: "var(--color-primary)" }}>
                  💵 Anticipos y Recibos de Caja
                </h3>
                <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "4px" }}>
                  Orden #{anticipoModalOrder.orderNumber || anticipoModalOrder.id} • {anticipoModalOrder.marca || anticipoModalOrder.vehicleMake || ""} {anticipoModalOrder.linea || anticipoModalOrder.vehicleModel || ""} ({anticipoModalOrder.placa || anticipoModalOrder.vehiclePlate || "S/P"}) — Cliente: {anticipoModalOrder.cliente || anticipoModalOrder.clientName || "Cliente"}
                </p>
              </div>
              <button onClick={() => setAnticipoModalOrder(null)} style={styles.closeBtn}>
                <X size={20} />
              </button>
            </div>

            {/* Metrics bar */}
            {(() => {
              const totalOrden = parseFloat(anticipoModalOrder.total) || 0;
              const totalAnticipos = getOrderTotalAnticipos(anticipoModalOrder);
              const saldoPendiente = Math.max(0, totalOrden - totalAnticipos);
              return (
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: "12px",
                  padding: "12px 20px",
                  backgroundColor: "rgba(15, 23, 42, 0.6)",
                  borderBottom: "1px solid rgba(255, 255, 255, 0.08)"
                }}>
                  <div style={{ backgroundColor: "rgba(255,255,255,0.03)", padding: "10px 14px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.06)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: "700" }}>Total Presupuesto</div>
                    <div style={{ fontSize: "1.2rem", fontWeight: "800", color: "#fff", marginTop: "2px" }}>{formatMoney(totalOrden)}</div>
                  </div>
                  <div style={{ backgroundColor: "rgba(16, 185, 129, 0.08)", padding: "10px 14px", borderRadius: "8px", border: "1px solid rgba(16, 185, 129, 0.25)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--color-success)", textTransform: "uppercase", fontWeight: "700" }}>Anticipos Abonados</div>
                    <div style={{ fontSize: "1.2rem", fontWeight: "800", color: "var(--color-success)", marginTop: "2px" }}>{formatMoney(totalAnticipos)}</div>
                  </div>
                  <div style={{ backgroundColor: saldoPendiente > 0 ? "rgba(245, 158, 11, 0.08)" : "rgba(59, 130, 246, 0.08)", padding: "10px 14px", borderRadius: "8px", border: `1px solid ${saldoPendiente > 0 ? "rgba(245, 158, 11, 0.3)" : "rgba(59, 130, 246, 0.25)"}` }}>
                    <div style={{ fontSize: "0.75rem", color: saldoPendiente > 0 ? "var(--color-warning)" : "var(--color-primary)", textTransform: "uppercase", fontWeight: "700" }}>Saldo Restante</div>
                    <div style={{ fontSize: "1.2rem", fontWeight: "800", color: saldoPendiente > 0 ? "var(--color-warning)" : "var(--color-primary)", marginTop: "2px" }}>{formatMoney(saldoPendiente)}</div>
                  </div>
                </div>
              );
            })()}

            {/* Modal Body */}
            <div style={{ ...styles.modalBody, flex: 1, overflowY: "auto", padding: "20px", display: "flex", flexDirection: "column", gap: "20px" }}>
              {/* Form Card: Registrar Anticipo */}
              <div style={{
                backgroundColor: "rgba(255, 255, 255, 0.02)",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: "12px",
                padding: "16px"
              }}>
                <h4 style={{ margin: "0 0 14px 0", fontSize: "0.95rem", color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Plus size={16} color="var(--color-primary)" /> Registrar Nuevo Anticipo
                </h4>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
                  <div>
                    <label style={styles.label}>Monto del Anticipo (Q) *</label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      className="input-field"
                      placeholder="Ej. 500.00"
                      value={anticipoMonto}
                      onChange={(e) => setAnticipoMonto(e.target.value)}
                      style={{ width: "100%", fontSize: "1rem", fontWeight: "bold" }}
                    />
                  </div>
                  <div>
                    <label style={styles.label}>Método de Pago *</label>
                    <select
                      className="input-field"
                      value={anticipoMetodo}
                      onChange={(e) => setAnticipoMetodo(e.target.value)}
                      style={{ width: "100%" }}
                    >
                      <option value="Efectivo">💵 Efectivo</option>
                      <option value="Transferencia">📲 Transferencia Bancaria</option>
                      <option value="Tarjeta">💳 Tarjeta de Débito / Crédito</option>
                      <option value="Cheque">📑 Cheque</option>
                      <option value="Depósito">🏦 Depósito Bancario</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                  <div>
                    <label style={styles.label}>Fecha y Hora</label>
                    <input
                      type="datetime-local"
                      className="input-field"
                      value={anticipoFecha}
                      onChange={(e) => setAnticipoFecha(e.target.value)}
                      style={{ width: "100%" }}
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginTop: "12px" }}>
                  <div>
                    <label style={styles.label}>No. Referencia / Boleta / Voucher</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Ej. Trx #123456 / Boleta 789"
                      value={anticipoReferencia}
                      onChange={(e) => setAnticipoReferencia(e.target.value)}
                      style={{ width: "100%" }}
                    />
                  </div>
                  <div>
                    <label style={styles.label}>Concepto / Notas</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Ej. Anticipo para compra de repuestos..."
                      value={anticipoNotas}
                      onChange={(e) => setAnticipoNotas(e.target.value)}
                      style={{ width: "100%" }}
                    />
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "16px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleRegistrarAnticipo(false)}
                    style={{ display: "flex", alignItems: "center", gap: "6px" }}
                  >
                    💾 Guardar Anticipo
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleRegistrarAnticipo(true)}
                    style={{ display: "flex", alignItems: "center", gap: "6px", backgroundColor: "var(--color-success)", borderColor: "var(--color-success)", fontWeight: "bold" }}
                  >
                    <Printer size={16} /> Registrar e Imprimir Recibo
                  </button>
                </div>
              </div>

              {/* History Card: Historial de Anticipos */}
              <div style={{
                backgroundColor: "rgba(255, 255, 255, 0.02)",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: "12px",
                padding: "16px"
              }}>
                <h4 style={{ margin: "0 0 14px 0", fontSize: "0.95rem", color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Receipt size={16} color="var(--color-success)" /> Historial de Anticipos Recibidos ({getOrderAnticiposList(anticipoModalOrder).length})
                </h4>

                {getOrderAnticiposList(anticipoModalOrder).length === 0 ? (
                  <div style={{ textAlign: "center", padding: "24px 10px", color: "var(--text-muted)", fontSize: "0.88rem" }}>
                    No hay anticipos registrados para esta orden aún.
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)", color: "var(--text-muted)" }}>
                          <th style={{ padding: "8px 10px" }}>Fecha</th>
                          <th style={{ padding: "8px 10px" }}>Monto</th>
                          <th style={{ padding: "8px 10px" }}>Método</th>
                          <th style={{ padding: "8px 10px" }}>Referencia / Notas</th>
                          <th style={{ padding: "8px 10px" }}>Registrado Por</th>
                          <th style={{ padding: "8px 10px", textAlign: "center" }}>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {getOrderAnticiposList(anticipoModalOrder).map((ant, idx) => (
                          <tr key={ant.id || idx} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                            <td style={{ padding: "10px", whiteSpace: "nowrap" }}>
                              {ant.fecha ? new Date(ant.fecha).toLocaleDateString("es-GT", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "N/D"}
                            </td>
                            <td style={{ padding: "10px", fontWeight: "800", color: "var(--color-success)" }}>
                              {formatMoney(ant.monto || 0)}
                            </td>
                            <td style={{ padding: "10px" }}>
                              <span style={{
                                padding: "3px 8px",
                                borderRadius: "4px",
                                backgroundColor: "rgba(59, 130, 246, 0.15)",
                                border: "1px solid rgba(59, 130, 246, 0.3)",
                                color: "var(--color-primary)",
                                fontSize: "0.76rem",
                                fontWeight: "600"
                              }}>
                                {ant.metodoPago || "Efectivo"}
                              </span>
                            </td>
                            <td style={{ padding: "10px", color: "var(--text-muted)", maxWidth: "220px" }}>
                              {ant.referencia && <div style={{ color: "#e2e8f0", fontWeight: "500" }}>Ref: {ant.referencia}</div>}
                              {ant.notas && <div style={{ fontSize: "0.78rem" }}>{ant.notas}</div>}
                              {!ant.referencia && !ant.notas && <span>-</span>}
                            </td>
                            <td style={{ padding: "10px", color: "var(--text-muted)", fontSize: "0.78rem" }}>
                              {ant.registradoPor || "Admin"}
                            </td>
                            <td style={{ padding: "10px", textAlign: "center" }}>
                              <div style={{ display: "flex", gap: "6px", justifyContent: "center" }}>
                                <button
                                  type="button"
                                  onClick={() => imprimirReciboAnticipo(anticipoModalOrder, ant)}
                                  className="btn btn-ghost"
                                  title="Imprimir Recibo de Caja"
                                  style={{ padding: "4px 8px", fontSize: "0.78rem", color: "var(--color-primary)", border: "1px solid rgba(59,130,246,0.3)" }}
                                >
                                  <Printer size={13} style={{ marginRight: "4px" }} /> Recibo
                                </button>
                                {isManager && (
                                  <button
                                    type="button"
                                    onClick={() => handleEliminarAnticipo(ant.id)}
                                    className="btn btn-ghost"
                                    title="Eliminar Anticipo"
                                    style={{ padding: "4px 8px", fontSize: "0.78rem", color: "var(--color-danger)", border: "1px solid rgba(239,68,68,0.3)" }}
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div style={{ display: "flex", justifyContent: "flex-end", padding: "14px 20px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setAnticipoModalOrder(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 📊 MODAL RELACIÓN DE COSTOS, GANANCIAS Y ESTADO DE RESULTADOS (P&L) */}
      {costosModalOrder && costosBudgetDraft && createPortal(
        <div style={styles.modalOverlay} className="modal-overlay-centered">
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "1020px", maxHeight: "94vh", display: "flex", flexDirection: "column" }}>
            {/* Header */}
            <div style={{ ...styles.modalHeader, display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "16px 20px" }}>
              <div>
                <h3 style={{ ...styles.modalTitle, display: "flex", alignItems: "center", gap: "8px", color: "var(--color-warning)" }}>
                  <TrendingUp size={20} /> Relación de Costos, Ganancias y Estado de Resultados
                </h3>
                <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "4px" }}>
                  Orden #{costosModalOrder.orderNumber || costosModalOrder.id} • {costosModalOrder.marca || costosModalOrder.vehicleMake || ""} {costosModalOrder.linea || costosModalOrder.vehicleModel || ""} ({costosModalOrder.placa || costosModalOrder.vehiclePlate || "S/P"}) — Cliente: {costosModalOrder.cliente || costosModalOrder.clientName || "Cliente"}
                </p>
              </div>
              <button onClick={() => setCostosModalOrder(null)} style={styles.closeBtn}>
                <X size={20} />
              </button>
            </div>

            {(() => {
              const breakdown = getOrderFinancialBreakdown(costosModalOrder, costosBudgetDraft);
              const isProfitPositive = breakdown.utilidadBruta >= 0;

              return (
                <>
                  {/* Top KPI Cards */}
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                    gap: "12px",
                    padding: "14px 20px",
                    backgroundColor: "rgba(15, 23, 42, 0.6)",
                    borderBottom: "1px solid rgba(255, 255, 255, 0.08)"
                  }}>
                    <div style={{ backgroundColor: "rgba(255,255,255,0.03)", padding: "10px 14px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.06)" }}>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: "700" }}>Venta Total Neta</div>
                      <div style={{ fontSize: "1.25rem", fontWeight: "800", color: "#fff", marginTop: "2px" }}>{formatMoney(breakdown.ventasNetas)}</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>Ingresos cotizados/facturados</div>
                    </div>

                    <div style={{ backgroundColor: "rgba(239, 68, 68, 0.06)", padding: "10px 14px", borderRadius: "8px", border: "1px solid rgba(239, 68, 68, 0.2)" }}>
                      <div style={{ fontSize: "0.75rem", color: "var(--color-danger)", textTransform: "uppercase", fontWeight: "700" }}>Costo Total Operativo</div>
                      <div style={{ fontSize: "1.25rem", fontWeight: "800", color: "var(--color-danger)", marginTop: "2px" }}>{formatMoney(breakdown.costosTotales)}</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>Repuestos + Mano Obra + Insumos</div>
                    </div>

                    <div style={{ backgroundColor: isProfitPositive ? "rgba(16, 185, 129, 0.08)" : "rgba(239, 68, 68, 0.12)", padding: "10px 14px", borderRadius: "8px", border: `1px solid ${isProfitPositive ? "rgba(16, 185, 129, 0.3)" : "rgba(239, 68, 68, 0.3)"}` }}>
                      <div style={{ fontSize: "0.75rem", color: isProfitPositive ? "var(--color-success)" : "var(--color-danger)", textTransform: "uppercase", fontWeight: "700" }}>Utilidad Bruta</div>
                      <div style={{ fontSize: "1.25rem", fontWeight: "900", color: isProfitPositive ? "var(--color-success)" : "var(--color-danger)", marginTop: "2px" }}>
                        {formatMoney(breakdown.utilidadBruta)}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>Ganancia neta del taller</div>
                    </div>

                    <div style={{ backgroundColor: "rgba(59, 130, 246, 0.08)", padding: "10px 14px", borderRadius: "8px", border: "1px solid rgba(59, 130, 246, 0.25)" }}>
                      <div style={{ fontSize: "0.75rem", color: "var(--color-primary)", textTransform: "uppercase", fontWeight: "700" }}>Margen sobre Ventas</div>
                      <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "var(--color-primary)", marginTop: "2px" }}>
                        {breakdown.margenBrutoPct.toFixed(1)}%
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>Rentabilidad porcentual</div>
                    </div>
                  </div>

                  {/* Body with Breakdown & P&L */}
                  <div style={{ ...styles.modalBody, flex: 1, overflowY: "auto", padding: "20px", display: "flex", flexDirection: "column", gap: "22px" }}>
                    {costosSavedAlert && (
                      <div style={{
                        padding: "10px 16px",
                        borderRadius: "8px",
                        backgroundColor: "rgba(16, 185, 129, 0.15)",
                        border: "1px solid rgba(16, 185, 129, 0.35)",
                        color: "var(--color-success)",
                        fontWeight: "700",
                        fontSize: "0.85rem",
                        textAlign: "center"
                      }}>
                        ✅ Costos y márgenes actualizados y guardados exitosamente en la orden.
                      </div>
                    )}

                    {/* Section 1: Item-by-item breakdown */}
                    <div style={{
                      backgroundColor: "rgba(255, 255, 255, 0.02)",
                      border: "1px solid rgba(255, 255, 255, 0.08)",
                      borderRadius: "12px",
                      padding: "16px"
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                        <h4 style={{ margin: 0, fontSize: "0.95rem", color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
                          <Calculator size={16} color="var(--color-primary)" /> Desglose Ítem por Ítem (Costos vs Venta)
                        </h4>
                        <span style={{ fontSize: "0.76rem", color: "var(--text-muted)", fontStyle: "italic" }}>
                          💡 Puedes calibrar el costo unitario directamente en la casilla de cada ítem.
                        </span>
                      </div>

                      {breakdown.items.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "20px", color: "var(--text-muted)" }}>
                          No hay ítems registrados en el presupuesto de esta orden.
                        </div>
                      ) : (
                        <div style={{ overflowX: "auto" }}>
                          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem", textAlign: "left" }}>
                            <thead>
                              <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)", color: "var(--text-muted)" }}>
                                <th style={{ padding: "8px 10px" }}>Categoría</th>
                                <th style={{ padding: "8px 10px" }}>Descripción / Ítem</th>
                                <th style={{ padding: "8px 10px", textAlign: "center" }}>Cant.</th>
                                <th style={{ padding: "8px 10px", textAlign: "right" }}>Costo Unit. (Q)</th>
                                <th style={{ padding: "8px 10px", textAlign: "right" }}>Costo Total (Q)</th>
                                <th style={{ padding: "8px 10px", textAlign: "right" }}>P. Venta Unit. (Q)</th>
                                <th style={{ padding: "8px 10px", textAlign: "right" }}>Venta Total (Q)</th>
                                <th style={{ padding: "8px 10px", textAlign: "right" }}>Ganancia (Q)</th>
                                <th style={{ padding: "8px 10px", textAlign: "right" }}>Margen</th>
                              </tr>
                            </thead>
                            <tbody>
                              {breakdown.items.map((it) => {
                                const isPos = it.profit >= 0;
                                return (
                                  <tr key={it.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                                    <td style={{ padding: "8px 10px", whiteSpace: "nowrap" }}>
                                      <span style={{
                                        padding: "2px 6px",
                                        borderRadius: "4px",
                                        backgroundColor: "rgba(255,255,255,0.05)",
                                        fontSize: "0.74rem",
                                        fontWeight: "600",
                                        color: "#cbd5e1"
                                      }}>
                                        {it.categoryLabel}
                                      </span>
                                    </td>
                                    <td style={{ padding: "8px 10px", fontWeight: "500", color: "#f1f5f9" }}>
                                      {it.desc}
                                    </td>
                                    <td style={{ padding: "8px 10px", textAlign: "center", color: "var(--text-muted)" }}>
                                      {it.qty}
                                    </td>
                                    {/* Costo Unitario Editable */}
                                    <td style={{ padding: "6px 8px", textAlign: "right" }}>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        className="input-field"
                                        value={it.costUnit === 0 ? "0" : it.costUnit}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          const newDraft = { ...costosBudgetDraft };
                                          const arr = [...(newDraft[it.typeKey] || [])];
                                          if (arr[it.typeIndex]) {
                                            const numVal = val === "" ? 0 : parseFloat(val) || 0;
                                            arr[it.typeIndex] = {
                                              ...arr[it.typeIndex],
                                              cost: val === "" ? "" : numVal,
                                              ...(it.typeKey === "parts" ? { purchasePrice: val === "" ? "" : numVal } : {})
                                            };
                                            newDraft[it.typeKey] = arr;
                                            setCostosBudgetDraft(newDraft);
                                          }
                                        }}
                                        style={{
                                          width: "85px",
                                          textAlign: "right",
                                          padding: "3px 6px",
                                          fontSize: "0.82rem",
                                          backgroundColor: "rgba(239, 68, 68, 0.08)",
                                          borderColor: "rgba(239, 68, 68, 0.25)",
                                          color: "#fca5a5",
                                          fontWeight: "bold"
                                        }}
                                      />
                                    </td>
                                    <td style={{ padding: "8px 10px", textAlign: "right", color: "var(--color-danger)", fontWeight: "600" }}>
                                      {formatMoney(it.costTotal)}
                                    </td>
                                    <td style={{ padding: "8px 10px", textAlign: "right", color: "#cbd5e1" }}>
                                      {formatMoney(it.saleUnit)}
                                    </td>
                                    <td style={{ padding: "8px 10px", textAlign: "right", color: "#fff", fontWeight: "700" }}>
                                      {formatMoney(it.saleTotal)}
                                    </td>
                                    <td style={{ padding: "8px 10px", textAlign: "right", color: isPos ? "var(--color-success)" : "var(--color-danger)", fontWeight: "800" }}>
                                      {formatMoney(it.profit)}
                                    </td>
                                    <td style={{ padding: "8px 10px", textAlign: "right" }}>
                                      <span style={{
                                        color: isPos ? "var(--color-success)" : "var(--color-danger)",
                                        fontWeight: "700",
                                        fontSize: "0.78rem"
                                      }}>
                                        {it.margin.toFixed(1)}%
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                            <tfoot>
                              <tr style={{ borderTop: "2px solid rgba(255,255,255,0.15)", fontWeight: "bold", fontSize: "0.86rem" }}>
                                <td colSpan={4} style={{ padding: "10px", color: "var(--text-muted)" }}>TOTALES ACUMULADOS:</td>
                                <td style={{ padding: "10px", textAlign: "right", color: "var(--color-danger)" }}>{formatMoney(breakdown.costosTotales)}</td>
                                <td></td>
                                <td style={{ padding: "10px", textAlign: "right", color: "#fff" }}>{formatMoney(breakdown.subtotalVentas)}</td>
                                <td style={{ padding: "10px", textAlign: "right", color: isProfitPositive ? "var(--color-success)" : "var(--color-danger)" }}>{formatMoney(breakdown.utilidadBruta)}</td>
                                <td style={{ padding: "10px", textAlign: "right", color: isProfitPositive ? "var(--color-success)" : "var(--color-danger)" }}>{breakdown.margenBrutoPct.toFixed(1)}%</td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Section 2: Estado de Resultados Formal (P&L Card) */}
                    <div style={{
                      backgroundColor: "rgba(15, 23, 42, 0.4)",
                      border: "1px solid rgba(255, 255, 255, 0.08)",
                      borderRadius: "12px",
                      padding: "18px"
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                        <h4 style={{ margin: 0, fontSize: "0.95rem", color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
                          <FileSpreadsheet size={16} color="var(--color-warning)" /> Estado de Resultados Específico de la Orden (P&L)
                        </h4>
                        <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          Moneda: Quetzales (GTQ)
                        </span>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "14px", fontSize: "0.86rem" }}>
                        {/* 1. Ingresos Operacionales */}
                        <div style={{ backgroundColor: "rgba(255,255,255,0.02)", borderRadius: "8px", padding: "12px", border: "1px solid rgba(255,255,255,0.05)" }}>
                          <div style={{ fontWeight: "700", color: "#93c5fd", marginBottom: "8px", textTransform: "uppercase", fontSize: "0.78rem", letterSpacing: "0.5px" }}>
                            (+) Ingresos Operacionales
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", color: "var(--text-muted)" }}>
                            <span>Ingresos por Mano de Obra:</span>
                            <span style={{ color: "#fff", fontWeight: "600" }}>{formatMoney(breakdown.ventasLabor)}</span>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", color: "var(--text-muted)" }}>
                            <span>Ingresos por Repuestos y Materiales:</span>
                            <span style={{ color: "#fff", fontWeight: "600" }}>{formatMoney(breakdown.ventasParts)}</span>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", color: "var(--text-muted)" }}>
                            <span>Ingresos por Insumos, Fluidos y Servicios Externos:</span>
                            <span style={{ color: "#fff", fontWeight: "600" }}>{formatMoney(breakdown.ventasInsumos + breakdown.ventasServices + breakdown.ventasTools)}</span>
                          </div>
                          {breakdown.descuento > 0 && (
                            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", color: "var(--color-danger)" }}>
                              <span>(-) Descuento Comercial Concedido:</span>
                              <span style={{ fontWeight: "600" }}>- {formatMoney(breakdown.descuento)}</span>
                            </div>
                          )}
                          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0 2px 0", borderTop: "1px dashed rgba(255,255,255,0.1)", marginTop: "4px", fontWeight: "bold" }}>
                            <span style={{ color: "#fff" }}>Total Ingresos Netos:</span>
                            <span style={{ color: "var(--color-primary)", fontSize: "0.95rem" }}>{formatMoney(breakdown.ventasNetas)}</span>
                          </div>
                        </div>

                        {/* 2. Costos Operacionales */}
                        <div style={{ backgroundColor: "rgba(255,255,255,0.02)", borderRadius: "8px", padding: "12px", border: "1px solid rgba(255,255,255,0.05)" }}>
                          <div style={{ fontWeight: "700", color: "#fca5a5", marginBottom: "8px", textTransform: "uppercase", fontSize: "0.78rem", letterSpacing: "0.5px" }}>
                            (-) Costos de Venta y Operación
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", color: "var(--text-muted)" }}>
                            <span>Costo de Mano de Obra (Comisiones de Técnicos):</span>
                            <span style={{ color: "var(--color-danger)", fontWeight: "600" }}>- {formatMoney(breakdown.costoLabor)}</span>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", color: "var(--text-muted)" }}>
                            <span>Costo de Compra de Repuestos:</span>
                            <span style={{ color: "var(--color-danger)", fontWeight: "600" }}>- {formatMoney(breakdown.costoParts)}</span>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", color: "var(--text-muted)" }}>
                            <span>Costo de Insumos, Fluidos y Terceros:</span>
                            <span style={{ color: "var(--color-danger)", fontWeight: "600" }}>- {formatMoney(breakdown.costoInsumos + breakdown.costoServices + breakdown.costoTools)}</span>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0 2px 0", borderTop: "1px dashed rgba(255,255,255,0.1)", marginTop: "4px", fontWeight: "bold" }}>
                            <span style={{ color: "#fff" }}>Total Costos de Operación:</span>
                            <span style={{ color: "var(--color-danger)", fontSize: "0.95rem" }}>- {formatMoney(breakdown.costosTotales)}</span>
                          </div>
                        </div>

                        {/* 3. Utilidad Neta / Margen Final */}
                        <div style={{
                          backgroundColor: isProfitPositive ? "rgba(16, 185, 129, 0.12)" : "rgba(239, 68, 68, 0.15)",
                          borderRadius: "10px",
                          padding: "14px 18px",
                          border: `1px solid ${isProfitPositive ? "rgba(16, 185, 129, 0.35)" : "rgba(239, 68, 68, 0.35)"}`,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "10px"
                        }}>
                          <div>
                            <div style={{ fontSize: "0.8rem", textTransform: "uppercase", fontWeight: "800", color: isProfitPositive ? "var(--color-success)" : "var(--color-danger)" }}>
                              (=) Utilidad Bruta Operacional de la Orden
                            </div>
                            <div style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginTop: "2px" }}>
                              Margen de ganancia: {breakdown.margenBrutoPct.toFixed(2)}% sobre ventas netas
                            </div>
                          </div>
                          <div style={{ fontSize: "1.5rem", fontWeight: "900", color: isProfitPositive ? "var(--color-success)" : "var(--color-danger)" }}>
                            {formatMoney(breakdown.utilidadBruta)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 20px", borderTop: "1px solid rgba(255,255,255,0.08)", flexWrap: "wrap", gap: "10px" }}>
                    <div style={{ display: "flex", gap: "10px" }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => guardarAjustesCostos()}
                        style={{ display: "flex", alignItems: "center", gap: "6px" }}
                      >
                        💾 Guardar Ajustes de Costos
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => imprimirEstadoResultadosOrden(costosModalOrder)}
                        style={{ display: "flex", alignItems: "center", gap: "6px", backgroundColor: "var(--color-warning)", borderColor: "var(--color-warning)", color: "#000", fontWeight: "bold" }}
                      >
                        <Printer size={16} /> Imprimir Estado de Resultados
                      </button>
                    </div>

                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setCostosModalOrder(null)}
                    >
                      Cerrar
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>,
        document.body
      )}

      <style>{`
        .suggestions-list {
          position: absolute;
          top: 100%;
          left: 0;
          right: 0;
          background: rgba(20, 24, 33, 0.98);
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          max-height: 160px;
          overflow-y: auto;
          z-index: 1000;
          margin-top: 4px;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.6);
          padding: 0;
          list-style: none;
        }
        .suggestion-item {
          padding: 10px 14px;
          cursor: pointer;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          transition: all 0.2s ease;
          text-align: left;
          font-size: 0.85rem;
          color: #e2e8f0;
        }
        .suggestion-item:hover {
          background: rgba(59, 130, 246, 0.15);
          color: var(--color-primary);
        }
        .card-edit-btn {
          opacity: 0.4;
        }
        .card-edit-btn:hover {
          opacity: 1;
          background: rgba(255, 255, 255, 0.08) !important;
        }
        .btn-warning-glow {
          background: rgba(245, 158, 11, 0.1);
          border: 1px solid rgba(245, 158, 11, 0.3);
          color: var(--color-warning);
          width: 100%;
        }
        .btn-warning-glow:hover {
          background: var(--color-warning);
          color: var(--text-dark);
          box-shadow: var(--shadow-neon-warning);
        }

        .btn-success-glow {
          background: rgba(16, 185, 129, 0.1);
          border: 1px solid rgba(16, 185, 129, 0.3);
          color: var(--color-success);
          width: 100%;
        }
        .btn-success-glow:hover {
          background: var(--color-success);
          color: var(--text-dark);
          box-shadow: var(--shadow-neon-success);
        }

        .btn-delete {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 10px;
          border-radius: 8px;
          background: rgba(239, 68, 68, 0.05);
          border: 1px solid rgba(239, 68, 68, 0.2);
          color: var(--color-danger);
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .btn-delete:hover {
          background: var(--color-danger);
          color: #fff;
          box-shadow: var(--shadow-neon-danger);
        }
      `}</style>

      {/* CLIENT MULTI-VEHICLE SELECTION MODAL */}
      <ClientVehiclesModal 
        isOpen={clientVehiclesModalData.isOpen}
        clienteNombre={clientVehiclesModalData.clienteNombre}
        vehicles={clientVehiclesModalData.vehicles}
        onSelectVehicle={applySelectedVehicle}
        onClose={() => setClientVehiclesModalData({ isOpen: false, clienteNombre: "", vehicles: [] })}
      />

      {/* EXPRESS QUOTE MODAL (COTIZACIÓN RÁPIDA SIN INGRESAR VEHÍCULO) */}
      <ExpressQuoteModal
        isOpen={showExpressQuoteModal}
        onClose={() => setShowExpressQuoteModal(false)}
        clientes={clientes}
        vehiculos={vehiculos}
        ordenes={ordenes}
        carwash={carwash}
        workshopInventory={workshopInventory}
        workshopBranding={workshopBranding}
        cotizacionesExpress={cotizacionesExpress}
        setCotizacionesExpress={setCotizacionesExpress}
        onConvertToOrder={handleConvertExpressToOrder}
        usuarioActual={usuarioActual}
      />
    </div>
  );
}

const styles = {
  suggestionsContainer: {
    position: "absolute",
    top: "100%",
    left: 0,
    width: "100%",
    backgroundColor: "var(--bg-surface)",
    border: "1px solid var(--border-glass-hover)",
    borderRadius: "10px",
    zIndex: 10,
    maxHeight: "150px",
    overflowY: "auto",
    marginTop: "4px",
    boxShadow: "0 10px 25px rgba(0, 0, 0, 0.5)",
  },
  suggestionItem: {
    padding: "10px 14px",
    cursor: "pointer",
    textAlign: "left",
    borderBottom: "1px solid rgba(255, 255, 255, 0.03)",
  },
  photoUploadContainer: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    width: "100%",
  },
  photoUploadLabel: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    padding: "12px",
    borderRadius: "10px",
    backgroundColor: "rgba(255, 255, 255, 0.03)",
    border: "1px dashed rgba(255, 255, 255, 0.15)",
    color: "var(--text-main)",
    fontWeight: "600",
    transition: "var(--transition-smooth)",
    width: "100%",
    gap: "8px",
  },
  photoPreviewsGrid: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    marginTop: "8px",
  },
  previewImageWrapper: {
    position: "relative",
    width: "60px",
    height: "60px",
    borderRadius: "8px",
    overflow: "hidden",
    border: "1px solid rgba(255, 255, 255, 0.1)",
  },
  previewImage: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  previewRemoveBtn: {
    position: "absolute",
    top: "2px",
    right: "2px",
    width: "16px",
    height: "16px",
    borderRadius: "50%",
    backgroundColor: "rgba(239, 68, 68, 0.8)",
    border: "none",
    color: "#fff",
    fontSize: "12px",
    lineHeight: "12px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  cardPhotosGrid: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    marginTop: "12px",
  },
  cardPhotoThumbnail: {
    width: "55px",
    height: "55px",
    borderRadius: "6px",
    objectFit: "cover",
    cursor: "pointer",
    border: "1px solid rgba(255, 255, 255, 0.08)",
    transition: "var(--transition-smooth)",
  },
  lightbox: {
    position: "fixed",
    top: 0,
    left: 0,
    width: "100vw",
    height: "100vh",
    backgroundColor: "rgba(0, 0, 0, 0.85)",
    zIndex: 1000,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxContent: {
    position: "relative",
    maxWidth: "90%",
    maxHeight: "90%",
  },
  lightboxImage: {
    maxWidth: "100%",
    maxHeight: "90vh",
    borderRadius: "8px",
    boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
  },
  lightboxCloseBtn: {
    position: "absolute",
    top: "-40px",
    right: "0",
    backgroundColor: "transparent",
    border: "none",
    color: "#fff",
    fontSize: "30px",
    cursor: "pointer",
  },
  container: {
    padding: "30px",
    display: "flex",
    flexDirection: "column",
    gap: "30px",
    width: "100%",
    overflowY: "auto",
    height: "100vh",
  },
  header: {
    textAlign: "left",
  },
  title: {
    fontSize: "2.2rem",
    fontWeight: "800",
    marginBottom: "5px",
    background: "linear-gradient(135deg, #fff 60%, var(--color-primary) 100%)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  managerGrid: {
    display: "grid",
    gridTemplateColumns: "1.1fr 2fr",
    gap: "30px",
    alignItems: "start",
  },
  workerGrid: {
    display: "flex",
    flexDirection: "column",
    width: "100%",
  },
  formCard: {
    padding: "24px",
    textAlign: "left",
    border: "1px solid rgba(255, 255, 255, 0.04)",
  },
  formHeader: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    marginBottom: "20px",
  },
  formTitle: {
    fontSize: "1.1rem",
    fontWeight: "700",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  inputGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  label: {
    fontSize: "0.85rem",
    fontWeight: "600",
    color: "var(--text-muted)",
  },
  inputWrapper: {
    position: "relative",
    display: "flex",
    alignItems: "center",
  },
  inputIcon: {
    position: "absolute",
    left: "14px",
    color: "rgba(255, 255, 255, 0.4)",
  },
  input: {
    paddingLeft: "42px",
  },
  select: {
    paddingLeft: "42px",
  },
  submitBtn: {
    width: "100%",
    marginTop: "10px",
  },
  listColumn: {
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    width: "100%",
  },
  searchCard: {
    display: "flex",
    alignItems: "center",
    padding: "4px 16px",
    border: "1px solid rgba(255, 255, 255, 0.05)",
  },
  searchIcon: {
    color: "var(--text-muted)",
    marginRight: "12px",
  },
  searchInput: {
    width: "100%",
    padding: "12px 0",
    background: "transparent",
    border: "none",
    color: "#fff",
    fontSize: "0.95rem",
    outline: "none",
  },
  orderListContainer: {
    width: "100%",
  },
  gridList: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))",
    gap: "20px",
    width: "100%",
  },
  orderCard: {
    padding: "20px",
    textAlign: "left",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    border: "1px solid rgba(255, 255, 255, 0.04)",
    minHeight: "220px",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "16px",
    gap: "10px",
  },
  clientName: {
    fontSize: "1.1rem",
    fontWeight: "700",
    color: "#fff",
  },
  vehicleText: {
    fontSize: "0.8rem",
    color: "var(--text-muted)",
    marginTop: "2px",
  },
  cardBody: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    paddingBottom: "16px",
    borderBottom: "1px solid rgba(255, 255, 255, 0.05)",
    marginBottom: "16px",
  },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: "0.85rem",
  },
  infoLabel: {
    color: "var(--text-muted)",
  },
  infoVal: {
    fontWeight: "600",
    color: "#fff",
  },
  infoValTotal: {
    fontWeight: "700",
    color: "var(--color-primary)",
  },
  infoValCom: {
    fontWeight: "600",
    color: "#10b981",
  },
  cardFooter: {
    display: "flex",
    gap: "10px",
    alignItems: "center",
  },
  cardActionBtn: {
    flex: 1,
    padding: "10px 14px",
    fontSize: "0.85rem",
    fontWeight: "700",
  },
  emptyState: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "60px 20px",
    color: "var(--text-muted)",
  },
  modalOverlay: {
    position: "fixed",
    top: 0,
    left: 0,
    width: "100vw",
    height: "100vh",
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    backdropFilter: "blur(5px)",
    zIndex: 999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  modalContent: {
    width: "90%",
    maxWidth: "600px",
    maxHeight: "90vh",
    display: "flex",
    flexDirection: "column",
    padding: "24px",
    border: "1px solid rgba(255,255,255,0.1)",
    boxShadow: "0 20px 40px rgba(0,0,0,0.6)",
    overflowY: "auto",
  },
  modalHeader: {
    marginBottom: "20px",
    textAlign: "left",
    borderBottom: "1px solid rgba(255,255,255,0.06)",
    paddingBottom: "12px",
  },
  modalBody: {
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    overflowY: "auto",
    paddingRight: "5px",
    marginBottom: "20px",
  },
  budgetSection: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    textAlign: "left",
  },
  budgetSecTitle: {
    fontSize: "0.95rem",
    fontWeight: "700",
    color: "var(--text-muted)",
  },
  budgetInputRow: {
    display: "flex",
    gap: "8px",
    alignItems: "center",
  },
  budgetList: {
    listStyle: "none",
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    maxHeight: "none",
    overflowY: "visible",
  },
  budgetItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    padding: "10px 12px",
    borderRadius: "8px",
    backgroundColor: "rgba(255, 255, 255, 0.02)",
    border: "1px solid rgba(255, 255, 255, 0.04)",
    fontSize: "0.9rem",
    wordBreak: "break-word",
  },
  btnDeleteBudget: {
    background: "transparent",
    border: "none",
    color: "var(--color-danger)",
    fontSize: "1.2rem",
    cursor: "pointer",
    lineHeight: "1",
    padding: "0 4px",
  },
  modalSummary: {
    borderTop: "1px solid rgba(255,255,255,0.06)",
    paddingTop: "15px",
    textAlign: "left",
  },
};
