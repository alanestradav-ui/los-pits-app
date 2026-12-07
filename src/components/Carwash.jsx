import React, { useState, useEffect } from "react";
import RecepcionCliente from "./RecepcionCliente";
import AnticiposModal, { totalAnticipos as totalAnticiposLavado } from "./AnticiposModal";
import { createPortal } from "react-dom";
import { 
  Car, 
  User, 
  Coins, 
  Search, 
  Plus, 
  CheckCircle, 
  Trash2, 
  Clock, 
  UserCheck,
  Warehouse,
  AlertTriangle,
  Edit,
  Pencil,
  X
} from "lucide-react";
import { formatMoney, setLocalStorage, setTenantLocalStorage, formatNumero } from "../utils/storage";
import { syncKeyToCloud } from "../utils/supabase";
import { findVehiclesForClient } from "../utils/vehicleHelpers";
import { DEFAULT_BRANDING, getCleanBranding, drawCanvasHeader, applyDocumentTheme } from "../utils/branding";
import ClientVehiclesModal from "./ClientVehiclesModal";
import { jsPDF } from "jspdf";
import { useEsMovil, leerEncargoMovil, borrarEncargosMovil } from "../utils/movil";
import { puedeCrearOrdenes } from "../utils/permisosOrdenes";
import { getSiguientePaso } from "../utils/pasosOrdenes";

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

export default function Carwash({ 
  carwash = [], 
  setCarwash, 
  softDelete,
  usuarioActual, 
  lavadores = [], 
  ordenes = [], 
  setOrdenes,
  carwashPresets = [],
  carwashInventory = [],
  setCarwashInventory,
  accesoriosInventory = [],
  setAccesoriosInventory,
  carwashConsumption = [],
  setCarwashConsumption,
  usuarios = [],
  cuentasPorCobrar = [],
  setCuentasPorCobrar,
  cuentasPorPagar = [],
  setCuentasPorPagar,
  clientes = [],
  setClientes,
  vehiculos = [],
  setVehiculos,
  tenantId = "lospits",
  addPuntosLealtad,
  workshopBranding = DEFAULT_BRANDING
}) {
  const [activeSubTab, setActiveSubTab] = useState("servicios"); // 'servicios' or 'inventario'

  const [cliente, setCliente] = useState("");
  const [telefono, setTelefono] = useState("");
  const [platePrefix, setPlatePrefix] = useState("P");
  const [plateNumber, setPlateNumber] = useState("");
  const [marca, setMarca] = useState("");
  const [linea, setLinea] = useState("");
  const [color, setColor] = useState("");
  const [fotos, setFotos] = useState([]);
  const [anio, setAnio] = useState("");
  const [kilometraje, setKilometraje] = useState("");
  // 💵 Anticipos y recibos de caja del lavado
  const [anticipoLavado, setAnticipoLavado] = useState(null);
  const [chasis, setChasis] = useState("");
  const [combustible, setCombustible] = useState(50);
  const [luces, setLuces] = useState([]);
  const [warningLightsList, setWarningLightsList] = useState(warningLightsDef);
  const [checklist, setChecklist] = useState(() => {
    const initial = {};
    defaultChecklistItems.forEach(item => {
      initial[item.id] = { status: "Bueno", note: "" };
    });
    return initial;
  });
  
  const [selectedLavadores, setSelectedLavadores] = useState([]);
  const [selectedPreset, setSelectedPreset] = useState(null);
  const [precioLavado, setPrecioLavado] = useState("");
  const [customPriceEnabled, setCustomPriceEnabled] = useState(false);
  const [editingCardId, setEditingCardId] = useState(null);
  const [editingWashOrder, setEditingWashOrder] = useState(null);
  const [editCardPrecioBase, setEditCardPrecioBase] = useState("");
  const [editCardComision, setEditCardComision] = useState("");
  const [trabajoAdicionalNombre, setTrabajoAdicionalNombre] = useState("");
  const [trabajoAdicionalPrecio, setTrabajoAdicionalPrecio] = useState("");
  const [selectedAccesorios, setSelectedAccesorios] = useState([]);
  const [inputAccessoryDesc, setInputAccessoryDesc] = useState("");
  const [inputAccessoryQty, setInputAccessoryQty] = useState("1");
  const [showAccessorySuggestions, setShowAccessorySuggestions] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => leerEncargoMovil("buscar_carwash") || "");
  // 📱 En celular el formulario de nuevo lavado se abre con un botón (o desde Inicio → "Nuevo lavado")
  const esMovil = useEsMovil();
  const [formMovilAbierto, setFormMovilAbierto] = useState(() => leerEncargoMovil("nuevo_lavado") === "1");
  useEffect(() => { borrarEncargosMovil(["buscar_carwash", "nuevo_lavado"]); }, []);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedFullPhoto, setSelectedFullPhoto] = useState(null);
  const [nit, setNit] = useState("");
  const [nombreFacturacion, setNombreFacturacion] = useState("");
  const [clienteSuggestions, setClienteSuggestions] = useState([]);
  const [clientVehiclesModalData, setClientVehiclesModalData] = useState({
    isOpen: false,
    clienteNombre: "",
    vehicles: []
  });

  const accessorySuggestions = inputAccessoryDesc.trim()
    ? (accesoriosInventory || []).filter(item => 
        (item.name || "").toLowerCase().includes(inputAccessoryDesc.toLowerCase()) || 
        (item.code || "").toLowerCase().includes(inputAccessoryDesc.toLowerCase())
      )
    : [];

  const handleAddAccessoryToOrder = (e) => {
    e.preventDefault();
    if (!inputAccessoryDesc.trim() || !inputAccessoryQty) return;
    const qty = parseInt(inputAccessoryQty);
    if (isNaN(qty) || qty <= 0) {
      alert("La cantidad debe ser mayor a 0");
      return;
    }
    const matchingAcc = (accesoriosInventory || []).find(item => (item.name || "").toLowerCase().trim() === inputAccessoryDesc.trim().toLowerCase());
    if (!matchingAcc) {
      alert("Selecciona un accesorio válido del inventario.");
      return;
    }
    if (qty > matchingAcc.quantity) {
      alert(`Stock insuficiente. Solo quedan ${matchingAcc.quantity} unidades.`);
      return;
    }

    setSelectedAccesorios(prev => {
      const exists = prev.find(item => item.id === matchingAcc.id);
      if (exists) {
        return prev.map(item => item.id === matchingAcc.id ? { ...item, qty: Math.min(matchingAcc.quantity, item.qty + qty) } : item);
      }
      return [...prev, {
        id: matchingAcc.id,
        code: matchingAcc.code,
        name: matchingAcc.name,
        qty: qty,
        salePrice: matchingAcc.salePrice,
        purchasePrice: matchingAcc.purchasePrice
      }];
    });

    setInputAccessoryDesc("");
    setInputAccessoryQty("1");
  };

  const handleRemoveAccessoryFromOrder = (idx) => {
    setSelectedAccesorios(prev => prev.filter((_, i) => i !== idx));
  };

  // Checkout split payment states
  const [checkoutOrder, setCheckoutOrder] = useState(null);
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

  // Carwash Insumos CRUD States
  const [itemName, setItemName] = useState("");
  const [presentation, setPresentation] = useState("");
  const [quantity, setQuantity] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [minStock, setMinStock] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [invSearchQuery, setInvSearchQuery] = useState("");

  const handleInventorySubmit = (e) => {
    e.preventDefault();
    if (!itemName.trim() || !quantity || !purchasePrice) {
      alert("Completa todos los campos obligatorios.");
      return;
    }

    const qty = parseInt(quantity);
    const cost = parseFloat(purchasePrice);
    const minS = minStock === "" ? 5 : parseInt(minStock);

    if (isNaN(qty) || qty < 0) {
      alert("La cantidad debe ser mayor o igual a 0.");
      return;
    }
    if (isNaN(cost) || cost < 0) {
      alert("El costo unitario debe ser mayor o igual a 0.");
      return;
    }
    if (isNaN(minS) || minS < 0) {
      alert("El stock mínimo debe ser un número entero mayor o igual a 0.");
      return;
    }

    if (editingId) {
      // Edit
      setCarwashInventory(
        carwashInventory.map((item) =>
          item.id === editingId
            ? { ...item, name: itemName.trim(), presentation: presentation.trim(), quantity: qty, purchasePrice: cost, minStock: minS }
            : item
        )
      );
      setEditingId(null);
    } else {
      // Add
      const exists = carwashInventory.some(item => item.name.toLowerCase().trim() === itemName.toLowerCase().trim());
      if (exists) {
        alert("Ya existe un insumo con este nombre.");
        return;
      }

      const nuevo = {
        id: Date.now(),
        name: itemName.trim(),
        presentation: presentation.trim(),
        quantity: qty,
        purchasePrice: cost,
        minStock: minS
      };
      setCarwashInventory([nuevo, ...carwashInventory]);
    }

    setItemName("");
    setPresentation("");
    setQuantity("");
    setPurchasePrice("");
    setMinStock("");
  };

  const iniciarEdicion = (item) => {
    setEditingId(item.id);
    setItemName(item.name);
    setPresentation(item.presentation || "");
    setQuantity(item.quantity.toString());
    setPurchasePrice(item.purchasePrice.toString());
    setMinStock(item.minStock !== undefined ? item.minStock.toString() : "5");
  };

  const eliminarItem = (id) => {
    if (window.confirm("¿Seguro que deseas eliminar este insumo de carwash?")) {
      setCarwashInventory(carwashInventory.filter(item => item.id !== id));
    }
  };

  const cancelarEdicion = () => {
    setEditingId(null);
    setItemName("");
    setPresentation("");
    setQuantity("");
    setPurchasePrice("");
    setMinStock("");
  };

  const registrarConsumo = (item) => {
    const qtyStr = prompt(`Ingresa la cantidad consumida de ${item.name} (Stock actual: ${item.quantity}):`);
    if (qtyStr === null) return;
    const qty = parseInt(qtyStr);
    if (isNaN(qty) || qty <= 0) {
      alert("Cantidad inválida.");
      return;
    }
    if (qty > item.quantity) {
      alert("Stock insuficiente.");
      return;
    }

    // Deduct stock
    setCarwashInventory(prev => prev.map(p => p.id === item.id ? { ...p, quantity: p.quantity - qty } : p));

    // Log consumption
    const cost = qty * item.purchasePrice;
    const logEntry = {
      id: Date.now(),
      itemId: item.id,
      name: item.name,
      quantity: qty,
      purchasePrice: item.purchasePrice,
      cost,
      fecha: new Date().toISOString()
    };
    setCarwashConsumption(prev => [logEntry, ...prev]);
    alert(`Se consumieron ${qty} unidades. Costo total de Q${formatNumero(cost)} cargado.`);
  };

  // Extract unique vehicles historically registered
  const getUniqueVehicles = () => {
    const vehiclesMap = {};
    
    // Add from global vehicles state first
    (vehiculos || []).forEach(v => {
      if (v.placa) {
        const p = v.placa.toUpperCase().trim();
        const owner = (clientes || []).find(c => c.telefono === v.clienteTelefono);
        vehiclesMap[p] = {
          placa: p,
          cliente: owner ? owner.nombre : "",
          telefono: v.clienteTelefono || "",
          marca: v.marca || "",
          linea: v.linea || "",
          color: v.color || "",
          chasis: v.chasis || "",
          anio: v.anio || ""
        };
      }
    });

    // Merge/override from local carwash entries just in case
    carwash.forEach(c => {
      if (c.vehiculo?.placa) {
        const p = c.vehiculo.placa.toUpperCase().trim();
        if (!vehiclesMap[p]) {
          vehiclesMap[p] = {
            placa: p,
            cliente: c.cliente || "",
            telefono: c.telefono || "",
            marca: c.vehiculo.marca || "",
            linea: c.vehiculo.linea || "",
            color: c.vehiculo.color || "",
            chasis: c.chasis || "",
            anio: c.anio || ""
          };
        }
      }
    });
    return Object.values(vehiclesMap);
  };

  const allVehicles = getUniqueVehicles();
  const suggestions = plateNumber.trim()
    ? allVehicles.filter(v => v.placa.toLowerCase().includes(plateNumber.toLowerCase()) || v.placa.toLowerCase().includes(`${platePrefix}-${plateNumber}`.toLowerCase()))
    : [];

  const handlePlacaChange = (e) => {
    const val = e.target.value;
    setPlateNumber(val);
    setShowSuggestions(true);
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
          nombreFacturacion: order.nombreFacturacion || order.cliente.trim(),
          fechaRegistro: new Date().toISOString()
        }];
        setTenantLocalStorage("clientes", updated, tenantId);
        return updated;
      });
    }

    const plc = (order.vehiculo?.placa || order.placa)?.toUpperCase()?.trim();
    const chs = order.chasis?.toUpperCase()?.trim();
    const vehMarca = (order.vehiculo?.marca || order.marca || "").trim();
    const vehLinea = (order.vehiculo?.linea || order.linea || "").trim();
    const vehColor = (order.vehiculo?.color || order.color || "").trim();
    const vehAnio = order.anio || "";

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
          marca: vehMarca || v.marca,
          linea: vehLinea || v.linea,
          anio: vehAnio || v.anio,
          color: vehColor || v.color,
          clienteTelefono: tel || v.clienteTelefono
        } : v) : [...safePrev, {
          placa: plc || "",
          chasis: chs || "",
          marca: vehMarca,
          linea: vehLinea,
          anio: vehAnio,
          color: vehColor,
          clienteTelefono: tel || "",
          fechaRegistro: new Date().toISOString()
        }];
        setTenantLocalStorage("vehiculos", updated, tenantId);
        return updated;
      });
    }
  };

  const guardarEdicionLavado = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editingWashOrder) return;

    const parsedPlate = parsePlate(editingWashOrder.vehiculo?.placa || "");
    const cleanNum = (editingWashOrder.plateNumber || parsedPlate.number || "").trim().toUpperCase();
    const pref = editingWashOrder.platePrefix || parsedPlate.prefix || "P";
    const fullPlaca = pref === "Extranjera" ? cleanNum : (cleanNum.includes("-") ? cleanNum : `${pref}-${cleanNum}`);

    const clienteVal = (editingWashOrder.cliente || "").trim() || "Cliente General";
    const telVal = (editingWashOrder.telefono || "").trim();
    const marcaVal = (editingWashOrder.vehiculo?.marca || editingWashOrder.marca || "").trim();
    const lineaVal = (editingWashOrder.vehiculo?.linea || editingWashOrder.linea || "").trim();
    const colorVal = (editingWashOrder.vehiculo?.color || editingWashOrder.color || "").trim();
    const tipoVal = (editingWashOrder.tipo || "").trim() || "Estándar";

    const updatedOrder = {
      ...editingWashOrder,
      cliente: clienteVal,
      telefono: telVal,
      tipo: tipoVal,
      nit: (editingWashOrder.nit || "").trim() || "C/F",
      nombreFacturacion: (editingWashOrder.nombreFacturacion || "").trim() || clienteVal,
      vehiculo: {
        ...(editingWashOrder.vehiculo || {}),
        placa: fullPlaca,
        marca: marcaVal,
        linea: lineaVal,
        color: colorVal
      },
      updatedAt: new Date().toISOString()
    };

    const updatedList = (carwash || []).map(c => c.id === editingWashOrder.id ? updatedOrder : c);
    setCarwash(updatedList);
    setTenantLocalStorage("carwash", updatedList, tenantId);

    if (typeof registrarClienteYVehiculo === "function") {
      registrarClienteYVehiculo(updatedOrder);
    }

    setEditingWashOrder(null);
    alert("¡Datos del lavado actualizados correctamente!");
  };

  const applySelectedVehicleCarwash = (v) => {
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

  const selectClienteSuggestionCarwash = (c) => {
    setCliente(c.nombre || "");
    if (c.telefono && (!telefono.trim() || telefono === "00000000")) setTelefono(c.telefono);
    if (c.nit && !nit.trim()) setNit(c.nit);
    if (c.nombreFacturacion && !nombreFacturacion.trim()) setNombreFacturacion(c.nombreFacturacion);
    setClienteSuggestions([]);

    const cVehicles = findVehiclesForClient({
      clienteNombre: c.nombre,
      clienteTelefono: c.telefono,
      clienteId: c.id,
      vehiculos,
      ordenes,
      carwash
    });

    if (cVehicles.length === 1) {
      applySelectedVehicleCarwash(cVehicles[0]);
    } else if (cVehicles.length > 1) {
      setClientVehiclesModalData({
        isOpen: true,
        clienteNombre: c.nombre,
        vehicles: cVehicles
      });
    }
  };

  const selectVehicle = (v) => {
    if (v.placa) {
      const parsed = parsePlate(v.placa);
      setPlatePrefix(parsed.prefix);
      setPlateNumber(parsed.number);
    } else {
      setPlatePrefix("P");
      setPlateNumber("");
    }
    // Only autofill client if currently empty or generic
    if (!cliente.trim() || cliente.trim() === "Cliente General") {
      setCliente(v.cliente || "");
    }
    if (!telefono.trim()) {
      setTelefono(v.telefono || "");
    }
    setMarca(v.marca || "");
    setLinea(v.linea || "");
    if (v.color) setColor(v.color);
    if (v.anio) setAnio(v.anio);
    if (v.chasis) setChasis(v.chasis);
    
    // Look up NIT and Billing name from owner if not set
    const owner = (clientes || []).find(c => c.telefono === v.telefono);
    if (owner) {
      if (owner.nit && !nit.trim()) setNit(owner.nit);
      if (owner.nombreFacturacion && !nombreFacturacion.trim()) setNombreFacturacion(owner.nombreFacturacion);
    }
    
    setShowSuggestions(false);
  };

  const userRolLower = String(usuarioActual?.rol || "").toLowerCase().trim();
  const isWorker = userRolLower === "lavador";
  const isAdmin = !usuarioActual || !usuarioActual.rol || userRolLower.includes("admin") || userRolLower.includes("gerente") || userRolLower.includes("jefe");
  const isManager = isAdmin || userRolLower.includes("cajero") || userRolLower.includes("carwash");
  // 📝 Colaboradores con acceso a Carwash también pueden registrar lavados nuevos
  const puedeIngresarOrdenes = isManager || puedeCrearOrdenes(usuarioActual, "carwash");

  const lavadoresList = Array.from(new Set([
    ...(Array.isArray(lavadores) ? lavadores : []),
    ...(Array.isArray(usuarios) ? usuarios : [])
      .filter(u => {
        const r = String(u.rol || "").toLowerCase().trim();
        return r === "lavador" || r === "carwash";
      })
      .map(u => u.user)
      .filter(Boolean)
  ]));

  const presetsList = (Array.isArray(carwashPresets) && carwashPresets.length > 0)
    ? carwashPresets
    : [
        { tipo: "Pequeño", precio: 70, comision: 5 },
        { tipo: "Mediano", precio: 90, comision: 7 },
        { tipo: "Grande", precio: 110, comision: 10 }
      ];

  // Inventory Metrics & Filtering
  const totalInvItems = (carwashInventory || []).length;
  const totalInvValue = (carwashInventory || []).reduce((sum, item) => sum + ((parseFloat(item.quantity) || 0) * (parseFloat(item.purchasePrice) || 0)), 0);
  const totalCostConsumed = (carwashConsumption || []).reduce((sum, log) => sum + (parseFloat(log.cost) || 0), 0);
  const totalWashesCount = (carwash || []).filter(c => c && c.estado === "Entregado").length || 1;
  const averageCostPerWash = totalCostConsumed / totalWashesCount;

  const filteredInvProducts = (carwashInventory || []).filter(item => {
    if (!invSearchQuery.trim()) return true;
    const q = invSearchQuery.toLowerCase().trim();
    return (
      (item.name && item.name.toLowerCase().includes(q)) ||
      (item.presentation && item.presentation.toLowerCase().includes(q))
    );
  });

  const [washFilterTab, setWashFilterTab] = useState("activos"); // 'activos' or 'entregados'
  const [editingBilledCarwash, setEditingBilledCarwash] = useState(null);

  const guardarBilledCarwashEdit = (updatedObj) => {
    if (!updatedObj) return;

    setCarwash(prev => (prev || []).map(c => c.id === updatedObj.id ? updatedObj : c));
    setEditingBilledCarwash(null);
    alert("¡Lavado facturado actualizado con éxito por Administración!");
  };

  // Filter washes by search query, tab and role
  const filteredCarwash = (carwash || []).filter(c => {
    if (!c) return false;
    const query = searchQuery.toLowerCase().trim();

    if (!query) {
      if (washFilterTab === "activos") {
        if (c.estado === "Entregado") return false;
      } else {
        if (c.estado !== "Entregado") return false;
      }
    }

    // All active/delivered washes are visible in Carwash module
    if (!query) return true;

    const matchesSearch = 
      (c.cliente && String(c.cliente).toLowerCase().includes(query)) ||
      (c.telefono && String(c.telefono).toLowerCase().includes(query)) ||
      (c.vehiculo?.placa && String(c.vehiculo.placa).toLowerCase().includes(query)) ||
      (c.vehiculo?.marca && String(c.vehiculo.marca).toLowerCase().includes(query)) ||
      (c.vehiculo?.linea && String(c.vehiculo.linea).toLowerCase().includes(query)) ||
      (c.nit && String(c.nit).toLowerCase().includes(query)) ||
      (c.tipo && String(c.tipo).toLowerCase().includes(query)) ||
      (c.lavador && String(c.lavador).toLowerCase().includes(query)) ||
      String(c.id).includes(query);
      
    return matchesSearch;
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

  const removePhoto = (index) => {
    setFotos((prev) => prev.filter((_, i) => i !== index));
  };

  const registrarLavado = (e) => {
    e.preventDefault();
    const cleanNum = plateNumber.trim().toUpperCase();
    if (!cliente.trim() || !telefono.trim() || !cleanNum || !marca.trim() || !linea.trim()) {
      alert("Completa todos los campos obligatorios (Placa, Cliente, Teléfono, Marca y Línea).");
      return;
    }

    const hasPreset = !!selectedPreset;
    const hasTrabajoAdicional = !!(trabajoAdicionalNombre.trim() || (parseFloat(trabajoAdicionalPrecio) || 0) > 0);
    const hasAccesorios = selectedAccesorios && selectedAccesorios.length > 0;

    if (!hasPreset && !hasTrabajoAdicional && !hasAccesorios) {
      alert("Debes seleccionar un tipo de lavado o ingresar un servicio adicional / accesorio.");
      return;
    }

    const fullPlaca = platePrefix === "Extranjera" ? cleanNum : `${platePrefix}-${cleanNum}`;

    const pBase = hasPreset 
      ? (customPriceEnabled ? (parseFloat(precioLavado) || selectedPreset.precio) : selectedPreset.precio)
      : 0;
    const pAdd = parseFloat(trabajoAdicionalPrecio) || 0;
    const pAccesorios = selectedAccesorios.reduce((sum, item) => sum + (item.salePrice * item.qty), 0);
    const totalPrecio = pBase + pAdd + pAccesorios;

    const tipoLavado = hasPreset 
      ? selectedPreset.tipo 
      : (trabajoAdicionalNombre.trim() || (hasAccesorios ? "Solo Accesorios" : "Servicio Adicional"));

    const comisionVal = hasPreset && selectedPreset.comision !== undefined 
      ? parseFloat(selectedPreset.comision) 
      : 0;

    const nuevo = {
      id: `cw_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      // 🛡️ Marca de registro nuevo: protege el lavado en este equipo hasta que la nube lo confirme
      // (evita que una sincronización lenta en celular lo haga desaparecer)
      _isNewOffline: true,
      isOfflineCreated: true,
      cliente: cliente.trim(),
      telefono: telefono.trim(),
      nit: nit.trim() || "C/F",
      nombreFacturacion: nombreFacturacion.trim() || cliente.trim(),
      vehiculo: {
        placa: fullPlaca,
        marca: marca.trim(),
        linea: linea.trim(),
        color: color.trim()
      },
      tipo: tipoLavado,
      precio: totalPrecio,
      precioBase: pBase,
      trabajoAdicionalNombre: trabajoAdicionalNombre.trim(),
      trabajoAdicionalPrecio: pAdd,
      accesoriosCargados: selectedAccesorios,
      lavadores: selectedLavadores,
      lavador: selectedLavadores && selectedLavadores.length > 0 ? selectedLavadores.join(", ") : "Sin asignar",
      creadoPor: usuarioActual?.user || "",
      fotos: fotos,
      estado: "En proceso",
      comision: comisionVal,
      fecha: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      anio: anio.trim(),
      kilometraje: kilometraje.trim(),
      chasis: chasis.toUpperCase().trim(),
      combustible,
      luces,
      checklist
    };

    setCarwash(prev => {
      const safePrev = Array.isArray(prev) ? prev : [];
      const exists = safePrev.some(c => String(c.id) === String(nuevo.id));
      const updated = exists ? safePrev : [nuevo, ...safePrev];
      setTenantLocalStorage("carwash", updated, tenantId);
      return updated;
    });
    registrarClienteYVehiculo(nuevo);
    if (typeof addPuntosLealtad === "function") {
      addPuntosLealtad(nuevo.telefono, nuevo.cliente, nuevo.precio, "carwash");
    }
    setWashFilterTab("activos");
    setSearchQuery("");
    setCliente("");
    setTelefono("");
    setPlatePrefix("P");
    setPlateNumber("");
    setMarca("");
    setLinea("");
    setColor("");
    setFotos([]);
    setSelectedLavadores([]);
    setSelectedPreset(null);
    setPrecioLavado("");
    setCustomPriceEnabled(false);
    setTrabajoAdicionalNombre("");
    setTrabajoAdicionalPrecio("");
    setSelectedAccesorios([]);
    setNit("");
    setNombreFacturacion("");
    setAnio("");
    setKilometraje("");
    setChasis("");
    setCombustible(50);
    setLuces([]);
    const initCheck = {};
    defaultChecklistItems.forEach(item => {
      initCheck[item.id] = { status: "Bueno", note: "" };
    });
    setChecklist(initCheck);
  };

  const asignarLavadores = (id, newList) => {
    setCarwash(
      carwash.map((c) => {
        if (c.id === id) {
          const isWorkshopWash = c.tallerOrderId || String(c.tipo || "").toLowerCase().trim() === "lavado de taller";
          const matched = (carwashPresets || []).find(p => p.tipo && String(p.tipo).toLowerCase().trim() === String(c.tipo).toLowerCase().trim());
          const totalComm = isWorkshopWash ? 5.0 : (matched && matched.comision !== undefined ? parseFloat(matched.comision) : (parseFloat(c.comision) || 5.0));
          return {
            ...c,
            lavadores: newList,
            lavador: newList.join(", "),
            comision: totalComm,
            updatedAt: new Date().toISOString()
          };
        }
        return c;
      })
    );
  };

  const avanzarLavado = (id) => {
    const wash = (carwash || []).find((c) => String(c.id) === String(id));
    if (!wash) return;
    const washerList = wash ? (wash.lavadores || (wash.lavador ? wash.lavador.split(", ").filter(Boolean) : [])) : [];
    if (washerList.length === 0) {
      alert("Por favor, asigna al menos un lavador a este servicio antes de avanzar.");
      return;
    }
    
    let cancelado = false;
    let isWorkshopCompleted = false;

    const nuevasCarwash = (carwash || []).map((c) => {
      if (String(c.id) === String(id)) {
        // CASE 1: Linked to a Workshop (Taller) order
        if (c.tallerOrderId) {
          // Transition linked Taller order to "Listo para entrega"
          if (typeof setOrdenes === "function") {
            setOrdenes((prevOrdenes) =>
              (prevOrdenes || []).map((o) =>
                String(o.id) === String(c.tallerOrderId)
                  ? { ...o, estado: "Listo para entrega", updatedAt: new Date().toISOString() }
                  : o
              )
            );
          }

          isWorkshopCompleted = true;

          // In Carwash module, this wash is completed and delivered back to the workshop
          return {
            ...c,
            estado: "Entregado",
            fecha: c.fecha || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            formaPagoDesc: "Lavado de Taller (Listo para entrega)",
            cajero: usuarioActual?.user || "Taller"
          };
        }

        // CASE 2: Regular standalone carwash order (usa los pasos configurados en Configuración)
        let nuevoEstado = c.estado;
        if (c.estado === "Listo para entrega" && isManager) {
          // Open split payment modal instead of directly updating order state!
          setCheckoutOrder({ ...c, total: Math.max(0, Math.round(((parseFloat(c.precio) || 0) - totalAnticiposLavado(c)) * 100) / 100), anticiposPrevios: totalAnticiposLavado(c) });
          setCheckoutNit(c.nit || "C/F");
          setCheckoutNombreFacturacion(c.nombreFacturacion || c.cliente);
          setCheckoutPayments({ efectivo: "", transferencia: "", cheque: "", tarjeta: "", credito: "" });
          setSelectedPaymentMethods([]);
          cancelado = true;
          return c;
        } else if (c.estado !== "Listo para entrega") {
          const siguiente = getSiguientePaso(workshopBranding, "carwash", c.estado);
          if (siguiente && siguiente !== "Entregado") nuevoEstado = siguiente;
        }
        return { ...c, estado: nuevoEstado, updatedAt: new Date().toISOString() };
      }
      return c;
    });

    if (!cancelado) {
      setCarwash(nuevasCarwash);
      if (isWorkshopCompleted) {
        alert("¡Lavado de taller completado con éxito! El vehículo ha regresado a Gestión de Taller con estado 'Listo para entrega'.");
      }
    }
  };

  const handleCheckoutSubmit = (e) => {
    e.preventDefault();
    if (!checkoutOrder) return;
    
    // Validate split payments (el total a cobrar ya descuenta los anticipos recibidos)
    let totalPaid = 0;
    const paymentMethodsSelected = selectedPaymentMethods;
    const anticiposPrevios = parseFloat(checkoutOrder.anticiposPrevios) || 0;
    const montoACobrar = Math.max(0, parseFloat(checkoutOrder.total) || 0);
    
    if (montoACobrar > 0 && paymentMethodsSelected.length === 0) {
      alert("Por favor selecciona al menos un método de pago.");
      return;
    }
    
    const breakdown = { efectivo: 0, transferencia: 0, cheque: 0, tarjeta: 0, credito: 0, ...(anticiposPrevios > 0 ? { anticiposPrevios } : {}) };
    
    if (montoACobrar <= 0) {
      totalPaid = 0; // 100% cubierto con anticipos
    } else if (paymentMethodsSelected.length === 1) {
      const method = paymentMethodsSelected[0];
      breakdown[method] = montoACobrar;
      totalPaid = montoACobrar;
    } else {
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
      if (Math.abs(totalPaid - montoACobrar) > 0.01) {
        alert(`La suma de los pagos (${formatMoney(totalPaid)}) debe ser igual al total a cobrar (${formatMoney(montoACobrar)}).`);
        return;
      }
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
          concepto: `Carwash Orden #${checkoutOrder.id} - ${checkoutOrder.tipo} (${checkoutOrder.vehiculo?.placa || "Auto"})`,
          origen: { modulo: "carwash", id: checkoutOrder.id },
          total: creditAmount,
          saldo: creditAmount,
          fecha: new Date().toISOString(),
          estado: "Pendiente",
          pagos: []
        };
        setCuentasPorCobrar([newCuenta, ...cuentasPorCobrar]);
      }
    }
    
    // Deduct stock of loaded accessories
    if (checkoutOrder.accesoriosCargados && checkoutOrder.accesoriosCargados.length > 0) {
      setAccesoriosInventory((prevInventory) => {
        const safeInventory = Array.isArray(prevInventory) ? prevInventory : [];
        return safeInventory.map(invItem => {
          const usedItem = checkoutOrder.accesoriosCargados.find(p => !p.inventarioDescontado && p.id === invItem.id);
          if (usedItem) {
            if (invItem.acquisitionMode === "consignacion" && setCuentasPorPagar) {
              const qtySold = usedItem.qty;
              const totalCost = qtySold * (invItem.purchasePrice || 0);
              if (totalCost > 0) {
                const nuevaCuenta = {
                  id: Date.now() + Math.random(),
                  proveedor: invItem.proveedor || invItem.brand || "Proveedor de Consignación",
                  concepto: `Consignación - Carwash Orden #${checkoutOrder.id} - Venta de accesorio: ${invItem.name} (${qtySold} uds) - Código: ${invItem.code}`,
                  total: totalCost,
                  saldo: totalCost,
                  fecha: new Date().toISOString(),
                  estado: "Pendiente",
                  pagos: []
                };
                setCuentasPorPagar(prevCuentas => [nuevaCuenta, ...(prevCuentas || [])]);
              }
            }
            return { ...invItem, quantity: Math.max(0, invItem.quantity - usedItem.qty) };
          }
          return invItem;
        });
      });
    }

    // Complete checkout & update carwash list
    const updatedCarwash = carwash.map(c => {
      if (c.id === checkoutOrder.id) {
        // Sync: If linked to Taller order, automatically transition linked Taller order to "Entregado"
        if (c.tallerOrderId) {
          setOrdenes((prevOrdenes) =>
            prevOrdenes.map((o) =>
              o.id === c.tallerOrderId ? { ...o, estado: "Entregado", fecha: new Date().toISOString() } : o
            )
          );
        }
        return {
          ...c,
          estado: "Entregado",
          nit: checkoutNit.trim() || "C/F",
          nombreFacturacion: checkoutNombreFacturacion.trim() || c.cliente,
          formaPago: breakdown,
          formaPagoDesc: [
            ...(anticiposPrevios > 0 ? [`ANTICIPOS PREVIOS (Q${formatNumero(anticiposPrevios)})`] : []),
            ...(montoACobrar > 0 ? paymentMethodsSelected.map(m => `${m.toUpperCase()} (Q${formatNumero(breakdown[m])})`) : [])
          ].join(", "),
          cajero: usuarioActual?.user || "Admin",
          fecha: new Date().toISOString()
        };
      }
      return c;
    });
    
    setCarwash(updatedCarwash);

    if (typeof addPuntosLealtad === "function" && checkoutOrder) {
      addPuntosLealtad(checkoutOrder.telefono || checkoutOrder.cliente, checkoutOrder.cliente, checkoutOrder.precio || checkoutOrder.total, "carwash");
    }

    setCheckoutOrder(null);
    alert("Servicio de carwash finalizado y cobrado con éxito.");
  };

  const exportarRecepcionImagen = async (o) => {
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
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    
    const checklistCount = defaultChecklistItems.length;
    const rowHeight = 35;

    const basePriceStr = (o.precioBase !== undefined && o.precioBase > 0) ? ` (${formatMoney(o.precioBase)})` : "";
    const addWorkStr = o.trabajoAdicionalNombre 
      ? ` + Trabajo Adicional: ${o.trabajoAdicionalNombre} (${formatMoney(o.trabajoAdicionalPrecio || 0)})` 
      : "";
    const accListStr = o.accesoriosCargados && o.accesoriosCargados.length > 0
      ? ` + Accesorios: ${o.accesoriosCargados.map(a => `${a.name} (x${a.qty})`).join(", ")}`
      : "";
    const motString = `Servicio de Carwash: ${o.tipo}${basePriceStr}${addWorkStr}${accListStr}. Lavado y aspirado del vehículo. Total: ${formatMoney(o.precio)}.`;
    const dummyCanvas = document.createElement("canvas");
    const dummyCtx = dummyCanvas.getContext("2d");
    dummyCtx.font = "13px 'Plus Jakarta Sans', sans-serif";
    const motifLines = wrapText(dummyCtx, motString, 690);
    const motiveBoxHeight = 35 + (motifLines.length * 18);
    
    const checklistStart = 495 + motiveBoxHeight + 40;
    const checklistEnd = checklistStart + 30 + (checklistCount * rowHeight);
    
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
    const page1End = lightsEnd + 180;
    const loadedCount = loadedImages.filter(img => img !== null).length;
    const hasPhotos = loadedCount > 0;
    const page2Height = hasPhotos ? 230 + (Math.ceil(loadedCount / 2) * 285) : 0;
    
    canvas.height = page1End + page2Height;
    const ctx = canvas.getContext("2d");
    const brand = getCleanBranding(workshopBranding);
    applyDocumentTheme(ctx, brand); // 🎨 Paleta configurada en toda la hoja
    
    ctx.fillStyle = "@fondo";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    drawCanvasHeader(ctx, canvas.width, brand);
    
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
        if (!isNaN(d.getTime())) return d.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
      }
      if (typeof order.id === "string" && order.id.includes("_")) {
        const ts = parseInt(order.id.split("_")[1]);
        if (!isNaN(ts) && ts > 100000000000) {
          const d = new Date(ts);
          if (!isNaN(d.getTime())) return d.toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
        }
      }
      return new Date().toLocaleDateString('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    };
    const dateFormatted = getOrderFormattedDate(o);
    ctx.fillText(`Fecha:  ${dateFormatted}`, 400, 194);
    ctx.textAlign = "left";
    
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
    ctx.fillText("COMPROBANTE DE RECEPCIÓN - CARWASH", 400, 256);
    ctx.textAlign = "left";
    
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

    drawMetaRow(ctx, "user", "Cliente:", o.cliente || "Cliente General", 40, 335, 175);
    drawMetaRow(ctx, "phone", "Teléfono:", o.telefono || "S/N", 40, 375, 175);
    drawMetaRow(ctx, "money", "Combustible:", `${o.combustible ?? 50}%`, 40, 415, 175);
    
    const vehName = `${o.vehiculo?.marca || ""} ${o.vehiculo?.linea || ""}`.trim() || "Vehículo General";
    drawMetaRow(ctx, "car", "Vehículo:", vehName, 410, 335);
    drawMetaRow(ctx, "calendar", "Modelo:", (o.anio || "N/A").toString(), 410, 375);
    drawMetaRow(ctx, "plate", "Placa:", o.vehiculo?.placa || "N/A", 410, 415);
    const mileageFormatted = o.kilometraje ? parseInt(o.kilometraje).toLocaleString() : "N/A";
    drawMetaRow(ctx, "speedometer", "Kilometraje:", mileageFormatted, 410, 455);
    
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
    
    if (hasPhotos) {
      const page2Start = page1End;
      
      ctx.fillStyle = "#f3f4f6";
      ctx.fillRect(0, page2Start, 800, 15);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, page2Start + 7);
      ctx.lineTo(800, page2Start + 7);
      ctx.stroke();

      const p2HeaderY = page2Start + 15;
      ctx.fillStyle = "#0a0c10";
      ctx.fillRect(0, p2HeaderY, 800, 80);
      
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(540, p2HeaderY);
      ctx.lineTo(500, p2HeaderY + 80);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 26px 'Orbitron', sans-serif";
      ctx.fillText("LOS PITS", 40, p2HeaderY + 48);
      
      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 9px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("ANEXO DE FOTOS DE INGRESO DE VEHÍCULO", 40, p2HeaderY + 65);
      
      ctx.fillStyle = "#ffffff";
      ctx.font = "12px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(`Placa: ${o.vehiculo?.placa || "N/A"}`, 560, p2HeaderY + 35);
      
      let clientTrunc = o.cliente || "N/A";
      if (ctx.measureText(`Cliente: ${clientTrunc}`).width > 200) {
        while (ctx.measureText(`Cliente: ${clientTrunc}...`).width > 200 && clientTrunc.length > 0) {
          clientTrunc = clientTrunc.slice(0, -1);
        }
        clientTrunc += "...";
      }
      ctx.fillText(`Cliente: ${clientTrunc}`, 560, p2HeaderY + 55);

      const photosStartY = p2HeaderY + 110;
      let px = 40;
      let py = photosStartY;
      
      loadedImages.forEach((img, index) => {
        if (img) {
          if (index > 0 && index % 2 === 0) {
            px = 40;
            py += 285;
          }
          ctx.strokeStyle = "#e5e7eb";
          ctx.lineWidth = 1;
          ctx.strokeRect(px, py, 340, 255);
          
          drawImageProportional(ctx, img, px, py, 340, 255);
          px += 380;
        }
      });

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
    pdf.save(`Recepcion_Carwash_${o.vehiculo?.placa || "auto"}.pdf`);
  };

  const eliminarLavado = (id) => {
    if (window.confirm("¿Seguro que deseas eliminar este servicio de carwash?")) {
      // 🗑️ Registrar en la Papelera para que ningún equipo lo vuelva a traer (y se pueda restaurar)
      const item = (carwash || []).find((c) => c.id === id);
      if (item && typeof softDelete === "function") softDelete("carwash", item, usuarioActual?.user);
      setCarwash(carwash.filter((c) => c.id !== id));
    }
  };

  return (
    <div style={styles.container} className="animate-fade-in">
      {/* Module Header */}
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}>Carwash & Lavado</h1>
          <p>
            {isWorker 
              ? `Panel de Lavados Asignados a: ${usuarioActual.user}` 
              : "Gestión de servicios de lavado, aspirado y detallado automotriz."}
          </p>
        </div>
      </div>

      {/* Subnavigation Tabs */}
      {isManager && (
        <div style={styles.subTabs}>
          <button 
            onClick={() => setActiveSubTab("servicios")}
            style={{ ...styles.subTabBtn, ...(activeSubTab === "servicios" ? styles.subTabActive : {}) }}
          >
            <Car size={16} /> Servicios de Lavado
          </button>
          <button 
            onClick={() => setActiveSubTab("inventario")}
            style={{ ...styles.subTabBtn, ...(activeSubTab === "inventario" ? styles.subTabActive : {}) }}
          >
            <Warehouse size={16} /> Inventario & Costos Insumos
          </button>
        </div>
      )}

      {/* RENDER WASH SERVICES TAB */}
      {activeSubTab === "servicios" && (
        <div className={puedeIngresarOrdenes ? "responsive-carwash-grid" : ""} style={puedeIngresarOrdenes ? undefined : styles.workerGrid}>
        
        {/* Left Column: Create Wash Job (Admin/Cajero y colaboradores autorizados) */}
        {puedeIngresarOrdenes && esMovil && !formMovilAbierto && (
          <button id="carwash-nuevo-lavado-movil" type="button" className="boton-nuevo-movil" style={{ background: "linear-gradient(135deg, #06b6d4, #a855f7)" }} onClick={() => setFormMovilAbierto(true)}>
            <Plus size={22} /> Registrar nuevo lavado
          </button>
        )}
        {puedeIngresarOrdenes && (!esMovil || formMovilAbierto) && (
          <div className="glass-panel" style={styles.formCard}>
            <div style={styles.formHeader}>
              <Plus size={20} color="var(--color-secondary)" />
              <h3 style={styles.formTitle}>Registrar Nuevo Lavado</h3>
              {esMovil && (
                <button type="button" onClick={() => setFormMovilAbierto(false)} style={{ marginLeft: "auto", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#fff", borderRadius: "10px", padding: "6px 12px", fontWeight: 700 }}>
                  Cerrar
                </button>
              )}
            </div>
            
            <form onSubmit={registrarLavado} style={styles.form}>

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
              <div style={styles.inputGroup}>
                <label style={styles.label}>Placa del Vehículo</label>
                <div style={{ position: "relative" }}>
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
                      onChange={(e) => {
                        setPlateNumber(e.target.value.toUpperCase());
                        setShowSuggestions(true);
                      }}
                      onFocus={() => setShowSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                      style={{ flex: 1, textTransform: "uppercase" }}
                    />
                  </div>
                  {showSuggestions && suggestions.length > 0 && (
                    <div style={styles.suggestionsContainer}>
                      {suggestions.map((v, i) => (
                        <div 
                          key={i} 
                          className="suggestion-item"
                          style={styles.suggestionItem}
                          onClick={() => selectVehicle(v)}
                        >
                          <div style={{ fontWeight: "700", color: "#fff", fontSize: "0.9rem" }}>{v.placa}</div>
                          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                            {v.marca} {v.linea} • {v.cliente}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>NIT (Opcional)</label>
                  <input
                    placeholder="Ej. 1234567-8"
                    className="input-field"
                    value={nit}
                    onChange={(e) => setNit(e.target.value)}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 2 }}>
                  <label style={styles.label}>Nombre de Facturación (Opcional)</label>
                  <input
                    placeholder="Ej. Juan López / Distribuidora XYZ"
                    className="input-field"
                    value={nombreFacturacion}
                    onChange={(e) => setNombreFacturacion(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ ...styles.inputGroup, flex: 1.2 }}>
                  <label style={styles.label}>Marca *</label>
                  <input
                    placeholder="Toyota, Honda..."
                    className="input-field"
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    required
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1.2 }}>
                  <label style={styles.label}>Línea / Modelo *</label>
                  <input
                    placeholder="Hilux, Civic..."
                    className="input-field"
                    value={linea}
                    onChange={(e) => setLinea(e.target.value)}
                    required
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 0.8 }}>
                  <label style={styles.label}>Color</label>
                  <input
                    placeholder="Gris, Rojo..."
                    className="input-field"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Año / Modelo</label>
                  <input
                    type="number"
                    placeholder="Ej. 2018"
                    className="input-field"
                    value={anio}
                    onChange={(e) => setAnio(e.target.value)}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Kilometraje</label>
                  <input
                    type="number"
                    placeholder="Ej. 85000"
                    className="input-field"
                    value={kilometraje}
                    onChange={(e) => setKilometraje(e.target.value)}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1.5 }}>
                  <label style={styles.label}>Chasis / VIN</label>
                  <input
                    placeholder="Chasis o VIN"
                    className="input-field"
                    value={chasis}
                    onChange={(e) => setChasis(e.target.value)}
                    style={{ textTransform: "uppercase" }}
                  />
                </div>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Nivel de Combustible</label>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", width: "100%", padding: "10px 0" }}>
                  <div style={{ position: "relative", width: "120px", height: "65px", display: "flex", justifyContent: "center", alignItems: "flex-end" }}>
                    <svg width="120" height="60" viewBox="0 0 100 50">
                      <path
                        d="M 15 45 A 35 35 0 0 1 85 45"
                        fill="none"
                        stroke="rgba(255, 255, 255, 0.08)"
                        strokeWidth="10"
                        strokeLinecap="round"
                      />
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
                      <circle cx="50" cy="45" r="4" fill="#fff" />
                    </svg>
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

              <div style={styles.inputGroup}>
                <label style={styles.label}>Testigos de Advertencia (Tablero)</label>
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
                <div style={{ display: "flex", gap: "8px", marginTop: "10px", alignItems: "center" }}>
                  <input
                    placeholder="Añadir Testigo (Ej. Freno de mano)"
                    id="custom-warning-label-carwash"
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
                      const inputEl = document.getElementById("custom-warning-label-carwash");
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
                <label style={styles.label}>Asignar Lavadores (Opcional)</label>
                <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", marginTop: "4px" }}>
                  {lavadoresList.map((l, i) => {
                    const isChecked = selectedLavadores.includes(l);
                    return (
                      <label key={i} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.9rem", cursor: "pointer", color: isChecked ? "#fff" : "var(--text-muted)", fontWeight: isChecked ? "bold" : "normal" }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            if (isChecked) {
                              setSelectedLavadores(selectedLavadores.filter(val => val !== l));
                            } else {
                              setSelectedLavadores([...selectedLavadores, l]);
                            }
                          }}
                          style={{ accentColor: "var(--color-secondary)" }}
                        />
                        {l}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.label}>Fotos del Vehículo (Recepción)</label>
                <div style={styles.photoUploadContainer}>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoChange}
                    style={{ display: "none" }}
                    id="carwash-photos-input"
                  />
                  <label htmlFor="carwash-photos-input" className="btn btn-ghost" style={styles.photoUploadLabel}>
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

              <div style={styles.presetSection}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <label style={{ ...styles.label, margin: 0 }}>
                    Tipo de Lavado (Opcional):
                  </label>
                  {selectedPreset && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPreset(null);
                        setPrecioLavado("");
                        setCustomPriceEnabled(false);
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--color-danger)",
                        fontSize: "0.8rem",
                        cursor: "pointer",
                        fontWeight: "600"
                      }}
                    >
                      ✕ Quitar selección
                    </button>
                  )}
                </div>
                <div style={styles.presetButtonsRow}>
                  {presetsList.map((p, idx) => {
                    const isSelected = selectedPreset?.tipo === p.tipo;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            setSelectedPreset(null);
                            setPrecioLavado("");
                            setCustomPriceEnabled(false);
                          } else {
                            setSelectedPreset(p);
                            setPrecioLavado(p.precio.toString());
                            setCustomPriceEnabled(false);
                          }
                        }}
                        className={`btn btn-preset-wash ${isSelected ? 'active-preset' : ''}`}
                        style={{
                          ...styles.presetBtnRow,
                          backgroundColor: isSelected ? "rgba(168, 85, 247, 0.2)" : "rgba(168, 85, 247, 0.05)",
                          borderColor: isSelected ? "var(--color-secondary)" : "rgba(168, 85, 247, 0.15)",
                          boxShadow: isSelected ? "var(--shadow-neon-secondary)" : "none",
                        }}
                      >
                        <span style={styles.presetName}>{p.tipo}</span>
                        <span style={styles.presetPrice}>{formatMoney(p.precio)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedPreset && (
                <div style={{
                  marginTop: "12px",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid rgba(168, 85, 247, 0.15)",
                  backgroundColor: "rgba(168, 85, 247, 0.03)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "0.9rem", color: "#fff" }}>
                      Precio establecido: <strong style={{ color: "var(--color-secondary)" }}>{formatMoney(selectedPreset.precio)}</strong>
                    </span>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", fontSize: "0.85rem", color: "var(--text-muted)" }}>
                      <input
                        type="checkbox"
                        checked={customPriceEnabled}
                        onChange={(e) => {
                          setCustomPriceEnabled(e.target.checked);
                          if (!e.target.checked) {
                            setPrecioLavado(selectedPreset.precio.toString());
                          }
                        }}
                        style={{ accentColor: "var(--color-secondary)", cursor: "pointer" }}
                      />
                      Ingresar otro valor
                    </label>
                  </div>
                  {customPriceEnabled && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <label style={styles.label}>Nuevo precio del lavado (Q) *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        placeholder="Ej. 75.00"
                        className="input-field"
                        value={precioLavado}
                        onChange={(e) => setPrecioLavado(e.target.value)}
                        style={{ width: "100%", boxSizing: "border-box" }}
                      />
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
                <div style={{ ...styles.inputGroup, flex: 2 }}>
                  <label style={styles.label}>Trabajo Adicional (Opcional)</label>
                  <input
                    placeholder="Ej. Pulido silvines / Lavado motor"
                    className="input-field"
                    value={trabajoAdicionalNombre}
                    onChange={(e) => setTrabajoAdicionalNombre(e.target.value)}
                  />
                </div>
                <div style={{ ...styles.inputGroup, flex: 1 }}>
                  <label style={styles.label}>Costo Adicional (Q)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    className="input-field"
                    value={trabajoAdicionalPrecio}
                    onChange={(e) => setTrabajoAdicionalPrecio(e.target.value)}
                  />
                </div>
              </div>
              {/* Accesorios cargados a la orden */}
              <div style={{ marginTop: "16px", borderTop: "1px solid rgba(255, 255, 255, 0.05)", paddingTop: "14px", textAlign: "left" }}>
                <label style={{ ...styles.label, marginBottom: "8px", display: "block" }}>Cargar Accesorios al Lavado (Opcional)</label>
                <div style={{ display: "flex", gap: "10px", alignItems: "flex-end" }}>
                  <div style={{ ...styles.inputGroup, flex: 3, position: "relative" }}>
                    <label style={{ ...styles.label, fontSize: "0.78rem" }}>Buscar Accesorio</label>
                    <input
                      placeholder="Escribe el nombre o código del accesorio..."
                      className="input-field"
                      value={inputAccessoryDesc}
                      onChange={(e) => {
                        setInputAccessoryDesc(e.target.value);
                        setShowAccessorySuggestions(true);
                      }}
                      onFocus={() => setShowAccessorySuggestions(true)}
                      onBlur={() => setTimeout(() => setShowAccessorySuggestions(false), 250)}
                    />
                    {showAccessorySuggestions && accessorySuggestions.length > 0 && (
                      <div style={styles.suggestionsContainer}>
                        {accessorySuggestions.map((item, idx) => (
                          <div 
                            key={idx}
                            style={styles.suggestionItem}
                            onMouseDown={() => {
                              setInputAccessoryDesc(item.name);
                              setShowAccessorySuggestions(false);
                            }}
                          >
                            <div style={{ fontWeight: "700", color: "#fff", fontSize: "0.85rem" }}>
                              {item.code} - {item.name} {item.brand ? `(${item.brand})` : ""}
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                              Stock: {item.quantity} | Venta: {formatMoney(item.salePrice)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div style={{ ...styles.inputGroup, flex: 1 }}>
                    <label style={{ ...styles.label, fontSize: "0.78rem" }}>Cant.</label>
                    <input
                      type="number"
                      placeholder="1"
                      className="input-field"
                      value={inputAccessoryQty}
                      onChange={(e) => setInputAccessoryQty(e.target.value)}
                      min="1"
                    />
                  </div>
                  <button
                    onClick={handleAddAccessoryToOrder}
                    type="button"
                    className="btn"
                    style={{
                      height: "40px",
                      padding: "0 16px",
                      backgroundColor: "rgba(168, 85, 247, 0.15)",
                      borderColor: "rgba(168, 85, 247, 0.3)",
                      color: "var(--color-secondary)",
                      fontWeight: "700",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer"
                    }}
                  >
                    Agregar
                  </button>
                </div>

                {/* Selected Accessories list */}
                {selectedAccesorios.length > 0 && (
                  <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "6px" }}>
                    {selectedAccesorios.map((item, idx) => (
                      <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "rgba(255, 255, 255, 0.02)", padding: "8px 12px", borderRadius: "8px", border: "1px solid rgba(255, 255, 255, 0.04)" }}>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span style={{ fontSize: "0.85rem", fontWeight: "600", color: "#fff" }}>{item.name}</span>
                          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Código: {item.code} | Cantidad: {item.qty} uds | Subtotal: {formatMoney(item.salePrice * item.qty)}</span>
                        </div>
                        <button
                          onClick={() => handleRemoveAccessoryFromOrder(idx)}
                          type="button"
                          style={{ background: "none", border: "none", color: "var(--color-danger)", cursor: "pointer", fontSize: "0.8rem", fontWeight: "700" }}
                        >
                          Eliminar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button type="submit" className="btn btn-secondary" style={styles.submitBtn}>
                <Car size={18} />
                Ingresar a Lavado
              </button>
            </form>
          </div>
        )}

        {/* Right Column: Search and Interactive List */}
        <div style={styles.listColumn}>
          {/* Tab Filter: Activos vs Historial Entregados */}
          <div style={{ display: "flex", gap: "10px", marginBottom: "12px" }}>
            <button
              type="button"
              onClick={() => setWashFilterTab("activos")}
              style={{
                flex: 1,
                padding: "10px 14px",
                fontSize: "0.85rem",
                fontWeight: "700",
                borderRadius: "8px",
                border: "none",
                cursor: "pointer",
                backgroundColor: washFilterTab === "activos" ? "var(--color-primary)" : "rgba(255,255,255,0.06)",
                color: "#fff",
                transition: "all 0.2s ease"
              }}
            >
              🧼 Lavados Activos ({(carwash || []).filter(c => c.estado !== "Entregado").length})
            </button>
            <button
              type="button"
              onClick={() => setWashFilterTab("entregados")}
              style={{
                flex: 1,
                padding: "10px 14px",
                fontSize: "0.85rem",
                fontWeight: "700",
                borderRadius: "8px",
                border: "none",
                cursor: "pointer",
                backgroundColor: washFilterTab === "entregados" ? "var(--color-primary)" : "rgba(255,255,255,0.06)",
                color: "#fff",
                transition: "all 0.2s ease"
              }}
            >
              📜 Historial Entregados ({(carwash || []).filter(c => c.estado === "Entregado").length})
            </button>
          </div>

          {/* Search Box */}
          <div className="glass-panel" style={styles.searchCard}>
            <Search size={18} style={styles.searchIcon} />
            <input
              type="text"
              placeholder="Buscar por cliente, teléfono, placa, marca o lavador..."
              style={styles.searchInput}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* List Area */}
          <div style={styles.orderListContainer}>
            {filteredCarwash.length === 0 ? (
              <div className="glass-panel" style={styles.emptyState}>
                <Car size={48} color="var(--text-muted)" style={{ marginBottom: "16px", opacity: 0.4 }} />
                <h3>No hay lavados registrados</h3>
                <p>Asigna un lavador y selecciona un tipo para registrar o ajusta los criterios de búsqueda.</p>
              </div>
            ) : (
              <div style={styles.gridList}>
                {filteredCarwash.map((c) => (
                  <div className="glass-panel" key={c.id} style={styles.orderCard}>
                    {/* Top Row: Service Description & Badges */}
                    <div style={styles.cardHeader}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <h4 style={styles.clientName}>{c.cliente || "Cliente General"}</h4>
                          {isManager && (
                            <button
                              type="button"
                              onClick={() => {
                                const p = parsePlate(c.vehiculo?.placa || "");
                                setEditingWashOrder({
                                  ...c,
                                  platePrefix: p.prefix,
                                  plateNumber: p.number,
                                  marca: c.vehiculo?.marca || "",
                                  linea: c.vehiculo?.linea || "",
                                  color: c.vehiculo?.color || "",
                                  cliente: c.cliente || "",
                                  telefono: c.telefono || "",
                                  nit: c.nit || "C/F",
                                  nombreFacturacion: c.nombreFacturacion || c.cliente || "",
                                  tipo: c.tipo || "Estándar"
                                });
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                color: "var(--color-secondary)",
                                cursor: "pointer",
                                padding: "2px",
                                display: "inline-flex",
                                alignItems: "center",
                                opacity: 0.8
                              }}
                              title="Editar Datos del Cliente y Vehículo"
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                        </div>
                        <p style={styles.vehicleText}>
                          {c.vehiculo ? `${c.vehiculo.marca} ${c.vehiculo.linea} (${c.vehiculo.placa})` : `Lavado ${c.tipo}`}
                        </p>
                        {c.tallerOrderId && (
                          <span className="badge" style={{ backgroundColor: "var(--color-primary-glow)", color: "var(--color-primary)", borderColor: "rgba(59, 130, 246, 0.3)", marginTop: "5px", padding: "3px 8px", fontSize: "0.7rem" }}>
                            🔧 Desde Taller
                          </span>
                        )}
                      </div>
                      <span className={`badge ${
                        c.estado === "En proceso" ? "badge-process" :
                        c.estado === "Listo para entrega" ? "badge-ready" : "badge-paid"
                      }`} style={{ borderColor: c.estado === "En proceso" ? "rgba(168, 85, 247, 0.3)" : "" }}>
                        {c.estado === "En proceso" && <Clock size={12} style={{ marginRight: "4px" }} />}
                        {c.estado}
                      </span>
                    </div>

                    {/* Middle Row: Assignee, Prices */}
                    <div style={styles.cardBody}>
                      {c.telefono && (
                        <div style={styles.infoRow}>
                          <span style={styles.infoLabel}>📞 Teléfono:</span>
                          <span style={styles.infoVal}>{c.telefono}</span>
                        </div>
                      )}
                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>🚗 Info Auto:</span>
                        <span style={styles.infoVal}>
                          {[c.vehiculo?.color].filter(Boolean).join("") || "Sin color"}
                        </span>
                      </div>
                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>🧼 Tipo Lavado:</span>
                        <span style={styles.infoVal}>{c.tipo}</span>
                      </div>
                      
                      <div style={styles.infoRow}>
                        <span style={styles.infoLabel}>🧼 Lavador(es):</span>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "flex-end", maxWidth: "60%" }}>
                          {lavadoresList.map((l, idx) => {
                            const washerList = c.lavadores || (c.lavador ? c.lavador.split(", ").filter(Boolean) : []);
                            const isChecked = washerList.includes(l);
                            return (
                              <label key={idx} style={{ display: "flex", alignItems: "center", gap: "3px", fontSize: "0.8rem", cursor: "pointer", color: isChecked ? "#fff" : "var(--text-muted)", fontWeight: isChecked ? "bold" : "normal" }}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={!(isManager || isWorker || puedeIngresarOrdenes) || (!isManager && c.estado === "Entregado")}
                                  onChange={() => {
                                    const newList = isChecked
                                      ? washerList.filter(val => val !== l)
                                      : [...washerList, l];
                                    asignarLavadores(c.id, newList);
                                  }}
                                  style={{ accentColor: "var(--color-secondary)" }}
                                />
                                {l}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                      
                      {editingCardId === c.id ? (
                        <div style={{ ...styles.infoRow, backgroundColor: "rgba(168, 85, 247, 0.05)", padding: "8px", borderRadius: "6px", margin: "6px 0", border: "1px dashed rgba(168, 85, 247, 0.2)", display: "block" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px", width: "100%" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <span style={{ fontSize: "0.8rem", color: "#fff", fontWeight: "600" }}>Editar Montos:</span>
                            </div>
                            <div style={{ display: "flex", gap: "8px" }}>
                              <div style={{ flex: 1 }}>
                                <label style={{ fontSize: "0.7rem", color: "var(--text-muted)", display: "block", marginBottom: "2px" }}>Precio Base (Q):</label>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="input-field"
                                  value={editCardPrecioBase}
                                  onChange={(e) => setEditCardPrecioBase(e.target.value)}
                                  style={{ width: "100%", padding: "4px 8px", fontSize: "0.8rem", height: "26px", backgroundColor: "rgba(0,0,0,0.3)" }}
                                />
                              </div>
                              <div style={{ flex: 1 }}>
                                <label style={{ fontSize: "0.7rem", color: "var(--text-muted)", display: "block", marginBottom: "2px" }}>Comisión (Q):</label>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="input-field"
                                  value={editCardComision}
                                  onChange={(e) => setEditCardComision(e.target.value)}
                                  style={{ width: "100%", padding: "4px 8px", fontSize: "0.8rem", height: "26px", backgroundColor: "rgba(0,0,0,0.3)" }}
                                />
                              </div>
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
                              <button
                                type="button"
                                onClick={() => setEditingCardId(null)}
                                className="btn btn-ghost"
                                style={{ padding: "2px 8px", fontSize: "0.75rem", height: "24px" }}
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const newBase = parseFloat(editCardPrecioBase) || 0;
                                  const newCom = parseFloat(editCardComision) || 0;
                                  const pAdd = c.trabajoAdicionalPrecio || 0;
                                  const pAccesorios = (c.accesoriosCargados || []).reduce((sum, item) => sum + (item.salePrice * item.qty), 0);
                                  const newTotal = newBase + pAdd + pAccesorios;

                                  setCarwash(prev => prev.map(item => item.id === c.id ? {
                                    ...item,
                                    precioBase: newBase,
                                    precio: newTotal,
                                    comision: newCom
                                  } : item));
                                  setEditingCardId(null);
                                }}
                                className="btn btn-secondary"
                                style={{ padding: "2px 8px", fontSize: "0.75rem", height: "24px", color: "#fff" }}
                              >
                                Guardar
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          {c.precioBase !== undefined && c.precioBase !== c.precio && (
                            <div style={styles.infoRow}>
                              <span style={styles.infoLabel}>💰 Precio Base:</span>
                              <span style={styles.infoVal}>{formatMoney(c.precioBase)}</span>
                            </div>
                          )}
                          {c.trabajoAdicionalNombre && (
                            <div style={styles.infoRow}>
                              <span style={styles.infoLabel}>➕ {c.trabajoAdicionalNombre}:</span>
                              <span style={styles.infoVal}>{formatMoney(c.trabajoAdicionalPrecio || 0)}</span>
                            </div>
                          )}
                          {c.accesoriosCargados && c.accesoriosCargados.length > 0 && (
                            <div style={{ marginTop: "6px", display: "flex", flexDirection: "column", gap: "2px", borderTop: "1px dashed rgba(255,255,255,0.05)", paddingTop: "6px", marginBottom: "6px" }}>
                              <span style={{ fontSize: "0.72rem", fontWeight: "700", color: "var(--text-muted)", textTransform: "uppercase" }}>💎 Accesorios:</span>
                              {c.accesoriosCargados.map((acc, idx) => (
                                <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem" }}>
                                  <span style={{ color: "var(--text-muted)" }}>• {acc.name} x{acc.qty}</span>
                                  <span style={{ color: "#fff", fontWeight: "600" }}>{formatMoney(acc.salePrice * acc.qty)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                          <div style={styles.infoRow}>
                            <span style={styles.infoLabel}>💰 Total Servicio:</span>
                            <span style={styles.infoValTotal}>{formatMoney(c.precio)}</span>
                          </div>
                          <div style={styles.infoRow}>
                            <span style={styles.infoLabel}>🪙 Comisión Lavado:</span>
                            <span style={styles.infoValCom}>
                              {formatMoney(c.comision)}
                              {(() => {
                                const list = c.lavadores && c.lavadores.length > 0 ? c.lavadores : (c.lavador ? c.lavador.split(", ").map(i => i.trim()).filter(Boolean) : []);
                                if (list.length > 1) {
                                  return <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginLeft: "4px" }}>({formatMoney(c.comision / list.length)} c/u)</span>;
                                }
                                return null;
                              })()}
                            </span>
                          </div>
                        </>
                      )}
                      
                      {c.fotos && c.fotos.length > 0 && (
                        <div style={styles.cardPhotosGrid}>
                          {c.fotos.map((foto, idx) => (
                            <img 
                              key={idx} 
                              src={foto} 
                              alt={`Lavado ${idx + 1}`} 
                              style={styles.cardPhotoThumbnail} 
                              onClick={() => setSelectedFullPhoto(foto)}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Footer Row: Action Buttons */}
                    <div style={styles.cardFooter}>
                      <button
                        onClick={() => exportarRecepcionImagen(c)}
                        className="btn btn-ghost"
                        style={{ padding: "10px 8px", fontSize: "0.82rem", display: "flex", alignItems: "center", gap: "4px" }}
                        title="Ver Hoja de Recepción"
                      >
                        📋 Ver Hoja
                      </button>

                      {/* 💵 Anticipos y recibo de caja (lavados propios del Carwash) */}
                      {!c.tallerOrderId && (c.estado !== "Entregado" || totalAnticiposLavado(c) > 0) && (
                        <button
                          type="button"
                          onClick={() => setAnticipoLavado(c)}
                          className="btn btn-ghost"
                          style={{ padding: "10px 8px", fontSize: "0.82rem", display: "flex", alignItems: "center", gap: "4px", color: "var(--color-success)", borderColor: "rgba(16,185,129,0.4)" }}
                          title="Cargar anticipos e imprimir recibo de caja"
                        >
                          💵 Anticipo{totalAnticiposLavado(c) > 0 ? ` (${formatMoney(totalAnticiposLavado(c))})` : ""}
                        </button>
                      )}

                      {isManager && c.estado !== "Entregado" && editingCardId !== c.id && (
                        <button
                          onClick={() => {
                            setEditingCardId(c.id);
                            setEditCardPrecioBase(c.precioBase !== undefined ? c.precioBase.toString() : c.precio.toString());
                            setEditCardComision(c.comision.toString());
                          }}
                          className="btn btn-ghost"
                          style={{ padding: "10px 8px", fontSize: "0.82rem", display: "flex", alignItems: "center", gap: "4px", color: "var(--color-secondary)" }}
                          title="Editar Precios y Comisiones"
                        >
                          <Edit size={16} />
                          Editar
                        </button>
                      )}

                      {/* Advance State */}
                      {c.estado !== "Entregado" && (
                        <button
                          onClick={() => avanzarLavado(c.id)}
                          className={`btn ${c.estado === "En proceso" ? "btn-warning-glow-wash" : "btn-success-glow"}`}
                          style={styles.cardActionBtn}
                        >
                          <CheckCircle size={16} />
                          {c.tallerOrderId 
                            ? (c.estado === "En proceso" ? "Completar y Regresar a Taller" : "Retornar a Taller (Listo)")
                            : (c.estado === "Listo para entrega"
                                ? "Facturar y Entregar"
                                : (() => {
                                    const sig = getSiguientePaso(workshopBranding, "carwash", c.estado);
                                    return !sig || sig === "Listo para entrega" ? "Completar Lavado" : `Pasar a: ${sig}`;
                                  })())
                          }
                        </button>
                      )}
                      
                      {isManager && (
                        <button
                          onClick={() => eliminarLavado(c.id)}
                          className="btn-delete"
                          style={styles.deleteBtn}
                          title="Eliminar Servicio"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                    {isManager && (
                      <button
                        type="button"
                        onClick={() => setEditingBilledCarwash({ ...c })}
                        className="btn btn-secondary"
                        style={{
                          padding: "6px 12px",
                          fontSize: "0.78rem",
                          marginTop: "8px",
                          width: "100%",
                          backgroundColor: "rgba(245, 158, 11, 0.15)",
                          borderColor: "rgba(245, 158, 11, 0.4)",
                          color: "#fde047",
                          fontWeight: "700",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "6px"
                        }}
                      >
                        ✏️ Editar Lavado Facturado (Administración)
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* RENDER CARWASH INVENTORY TAB */}
      {activeSubTab === "inventario" && isManager && (
        <div style={{ display: "flex", flexDirection: "column", gap: "30px" }}>
          {/* Inventory Metrics Row */}
          <div style={styles.metricsRow}>
            <div className="glass-panel" style={styles.metricCard}>
              <div style={{ ...styles.iconBg, backgroundColor: "var(--color-secondary-glow)" }}>
                <Warehouse size={20} color="var(--color-secondary)" />
              </div>
              <div style={styles.metricInfo}>
                <span style={styles.metricLabel}>Insumos Registrados</span>
                <span style={styles.metricValue}>{totalInvItems}</span>
              </div>
            </div>

            <div className="glass-panel" style={styles.metricCard}>
              <div style={{ ...styles.iconBg, backgroundColor: "var(--color-warning-glow)" }}>
                <Coins size={20} color="var(--color-warning)" />
              </div>
              <div style={styles.metricInfo}>
                <span style={styles.metricLabel}>Valorización de Insumos</span>
                <span style={{ ...styles.metricValue, color: "var(--color-warning)" }}>{formatMoney(totalInvValue)}</span>
              </div>
            </div>

            <div className="glass-panel" style={styles.metricCard}>
              <div style={{ ...styles.iconBg, backgroundColor: "var(--color-danger-glow)" }}>
                <Coins size={20} color="var(--color-danger)" />
              </div>
              <div style={styles.metricInfo}>
                <span style={styles.metricLabel}>Total Consumo Cargado</span>
                <span style={{ ...styles.metricValue, color: "var(--color-danger)" }}>{formatMoney(totalCostConsumed)}</span>
              </div>
            </div>

            <div className="glass-panel" style={styles.metricCard}>
              <div style={{ ...styles.iconBg, backgroundColor: "rgba(6, 182, 212, 0.15)" }}>
                <Coins size={20} color="#06b6d4" />
              </div>
              <div style={styles.metricInfo}>
                <span style={styles.metricLabel}>Costo Promedio Insumos / Lavado</span>
                <span style={{ ...styles.metricValue, color: "#06b6d4" }}>{formatMoney(averageCostPerWash)}</span>
              </div>
            </div>
          </div>

          {/* Grid CRUD */}
          <div className="responsive-carwash-grid">
            {/* Left Form: CRUD */}
            <div className="glass-panel" style={styles.formCard}>
              <div style={styles.formHeader}>
                <Plus size={20} color="var(--color-secondary)" />
                <h3 style={styles.formTitle}>
                  {editingId ? "Editar Insumo" : "Agregar Insumo Carwash"}
                </h3>
              </div>

              <form onSubmit={handleInventorySubmit} style={styles.form}>
                <div style={{ display: "flex", gap: "10px" }}>
                  <div style={{ ...styles.inputGroup, flex: 2 }}>
                    <label style={styles.label}>Nombre del Insumo *</label>
                    <input
                      placeholder="Ej. Shampoo con Cera, Silicona"
                      className="input-field"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      required
                    />
                  </div>
                  <div style={{ ...styles.inputGroup, flex: 1 }}>
                    <label style={styles.label}>Presentación / Tamaño</label>
                    <input
                      placeholder="Ej. Litro, Galón, Unidad"
                      className="input-field"
                      value={presentation}
                      onChange={(e) => setPresentation(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px" }}>
                  <div style={{ ...styles.inputGroup, flex: 1 }}>
                    <label style={styles.label}>Stock *</label>
                    <input
                      type="number"
                      placeholder="Ej. 10"
                      className="input-field"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      min="0"
                      required
                    />
                  </div>
                  <div style={{ ...styles.inputGroup, flex: 1 }}>
                    <label style={styles.label}>Costo Unitario (Q) *</label>
                    <input
                      type="number"
                      placeholder="Costo"
                      className="input-field"
                      value={purchasePrice}
                      onChange={(e) => setPurchasePrice(e.target.value)}
                      min="0"
                      step="any"
                      required
                    />
                  </div>
                  <div style={{ ...styles.inputGroup, flex: 1 }}>
                    <label style={styles.label}>Mín. Alerta</label>
                    <input
                      type="number"
                      placeholder="Mínimo (Def: 5)"
                      className="input-field"
                      value={minStock}
                      onChange={(e) => setMinStock(e.target.value)}
                      min="0"
                    />
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                  {editingId && (
                    <button type="button" className="btn btn-ghost" onClick={cancelarEdicion} style={{ flex: 1 }}>
                      Cancelar
                    </button>
                  )}
                  <button type="submit" className="btn btn-secondary" style={{ flex: 2 }}>
                    {editingId ? "Actualizar Insumo" : "Registrar Insumo"}
                  </button>
                </div>
              </form>
            </div>

            {/* Right: Table */}
            <div style={styles.listColumn}>
              <div className="glass-panel" style={styles.searchCard}>
                <Search size={18} style={styles.searchIcon} />
                <input
                  type="text"
                  placeholder="Buscar insumos por nombre..."
                  style={styles.searchInput}
                  value={invSearchQuery}
                  onChange={(e) => setInvSearchQuery(e.target.value)}
                />
              </div>

              <div className="glass-panel" style={{ padding: "20px", border: "1px solid rgba(255, 255, 255, 0.04)" }}>
                {filteredInvProducts.length === 0 ? (
                  <div style={styles.emptyState}>
                    <Warehouse size={48} color="var(--text-muted)" style={{ marginBottom: "16px", opacity: 0.4 }} />
                    <h3>No hay insumos registrados</h3>
                    <p>Usa el buscador o agrega en el formulario lateral.</p>
                  </div>
                ) : (
                  <div style={styles.tableResponsive}>
                    <table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>Insumo</th>
                          <th style={styles.th}>Presentación</th>
                          <th style={styles.th}>Stock</th>
                          <th style={styles.th}>Costo Unitario</th>
                          <th style={styles.th} style={{ textAlign: "right", paddingRight: "16px" }}>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredInvProducts.map((p) => {
                          const currentMinStock = p.minStock !== undefined ? p.minStock : 5;
                          const isLowStock = p.quantity <= currentMinStock;
                          return (
                            <tr 
                              key={p.id} 
                              style={{ 
                                ...styles.tr,
                                backgroundColor: isLowStock ? "rgba(239, 68, 68, 0.02)" : "transparent",
                                borderLeft: isLowStock ? "3px solid var(--color-danger)" : "none"
                              }}
                            >
                              <td style={styles.td}>
                                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                  <span style={{ color: "#fff", fontWeight: "600" }}>{p.name}</span>
                                  {isLowStock && (
                                    <span style={{ color: "var(--color-danger)", fontSize: "0.72rem", fontWeight: "bold", display: "flex", alignItems: "center", gap: "4px" }}>
                                      <AlertTriangle size={12} /> Stock bajo (Mínimo: {currentMinStock})
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td style={styles.td}>
                                {p.presentation || <span style={{ color: "var(--text-muted)", fontStyle: "italic" }}>-</span>}
                              </td>
                              <td style={{ ...styles.td, fontWeight: "700", color: isLowStock ? "var(--color-danger)" : "#fff" }}>
                                {p.quantity} uds
                              </td>
                              <td style={{ ...styles.td, color: "var(--color-secondary)", fontWeight: "700" }}>
                                {formatMoney(p.purchasePrice)}
                              </td>
                              <td style={styles.td}>
                                <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                                  <button 
                                    onClick={() => registrarConsumo(p)}
                                    style={{ background: "rgba(168, 85, 247, 0.1)", border: "1px solid rgba(168, 85, 247, 0.3)", borderRadius: "4px", padding: "4px 8px", cursor: "pointer", color: "var(--color-secondary)", fontSize: "0.75rem", fontWeight: "bold" }}
                                    title="Consumir"
                                    disabled={p.quantity <= 0}
                                  >
                                    Consumir
                                  </button>
                                  <button 
                                    onClick={() => iniciarEdicion(p)}
                                    style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary)" }}
                                    title="Editar"
                                  >
                                    <Edit size={16} />
                                  </button>
                                  <button 
                                    onClick={() => eliminarItem(p.id)}
                                    style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-danger)" }}
                                    title="Eliminar"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🔐 COBRO Y FACTURACIÓN: MODAL DE PAGO DIVIDIDO */}
      {anticipoLavado && (
        <AnticiposModal
          orden={anticipoLavado}
          totalOrden={parseFloat(anticipoLavado.precio) || 0}
          tipoOrden="Carwash"
          servicio={anticipoLavado.tipo || ""}
          usuarioActual={usuarioActual}
          puedeEliminar={isManager}
          workshopBranding={workshopBranding}
          onGuardar={(actualizada) => {
            setCarwash(prev => (Array.isArray(prev) ? prev : []).map(x => String(x.id) === String(actualizada.id) ? actualizada : x));
            setAnticipoLavado(actualizada);
          }}
          onClose={() => setAnticipoLavado(null)}
        />
      )}

      {checkoutOrder && createPortal(
        <div style={styles.modalOverlay} className="modal-overlay-centered">
          <div className="glass-panel" style={{ ...styles.modalContent, maxWidth: "500px" }}>
            <div style={styles.modalHeader}>
              <h2 style={{ fontSize: "1.4rem", fontWeight: "800", color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
                <Coins size={22} color="var(--color-secondary)" /> Cobro y Facturación
              </h2>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "2px" }}>
                Servicio Carwash | Cliente: {checkoutOrder.cliente}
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
                  <label style={styles.label}>Nombre Facturación</label>
                  <input
                    className="input-field"
                    value={checkoutNombreFacturacion}
                    onChange={(e) => setCheckoutNombreFacturacion(e.target.value)}
                  />
                </div>
              </div>

              <div style={{
                backgroundColor: "rgba(255, 255, 255, 0.02)",
                padding: "15px",
                borderRadius: "10px",
                border: "1px solid rgba(255, 255, 255, 0.05)",
                margin: "10px 0"
              }}>
                {(parseFloat(checkoutOrder.anticiposPrevios) || 0) > 0 && (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px", fontSize: "0.85rem", color: "var(--text-muted)" }}>
                      <span>Total del servicio:</span>
                      <span>{formatMoney(checkoutOrder.precio)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", fontSize: "0.85rem", color: "var(--color-success)", fontWeight: 700 }}>
                      <span>(-) Anticipos recibidos:</span>
                      <span>-{formatMoney(checkoutOrder.anticiposPrevios)}</span>
                    </div>
                  </>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                  <span style={{ color: "var(--text-muted)", fontSize: "0.9rem", fontWeight: "600" }}>{(parseFloat(checkoutOrder.anticiposPrevios) || 0) > 0 ? "Saldo a Cobrar:" : "Total a Cobrar:"}</span>
                  <span style={{ color: "var(--color-secondary)", fontSize: "1.2rem", fontWeight: "900" }}>{formatMoney(checkoutOrder.total)}</span>
                </div>
                {(parseFloat(checkoutOrder.total) || 0) <= 0 && (
                  <div style={{ fontSize: "0.8rem", color: "var(--color-success)", fontWeight: 700, marginBottom: "8px" }}>✅ El servicio está cubierto en su totalidad con anticipos. Solo confirma la entrega.</div>
                )}
                
                {/* Payment Methods Checkboxes */}
                <label style={{ ...styles.label, marginBottom: "8px" }}>Seleccionar Método(s) de Pago:</label>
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
                        backgroundColor: isChecked ? "rgba(168, 85, 247, 0.1)" : "rgba(255,255,255,0.02)",
                        padding: "8px",
                        borderRadius: "6px",
                        border: `1px solid ${isChecked ? "var(--color-secondary)" : "rgba(255,255,255,0.05)"}`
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
              </div>

              {/* Detailed Payment Inputs if multiple methods selected */}
              {selectedPaymentMethods.length > 1 && (
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Desglose de Montos:</label>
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
              )}

              {/* Total validation and feedback */}
              {(() => {
                let sumPaid = 0;
                if (selectedPaymentMethods.length === 1) {
                  sumPaid = checkoutOrder.total;
                } else {
                  selectedPaymentMethods.forEach(method => {
                    sumPaid += parseFloat(checkoutPayments[method] || 0);
                  });
                }
                const diff = checkoutOrder.total - sumPaid;
                const isMatch = Math.abs(diff) < 0.01;
                return (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "10px", fontSize: "0.85rem" }}>
                    <span style={{ color: "var(--text-muted)" }}>Monto asignado:</span>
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
                    let sumPaid = 0;
                    if (selectedPaymentMethods.length === 1) {
                      sumPaid = checkoutOrder.total;
                    } else {
                      selectedPaymentMethods.forEach(method => {
                        sumPaid += parseFloat(checkoutPayments[method] || 0);
                      });
                    }
                    return Math.abs(sumPaid - checkoutOrder.total) > 0.01;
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

      <style>{`
        .btn-preset-wash {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 16px;
          border-radius: 12px;
          background: rgba(168, 85, 247, 0.05);
          border: 1px solid rgba(168, 85, 247, 0.15);
          color: #fff;
          cursor: pointer;
          transition: all 0.2s ease;
          text-align: left;
        }
        .btn-preset-wash:hover {
          background: rgba(168, 85, 247, 0.12);
          border-color: var(--color-secondary);
          transform: translateY(-2px);
          box-shadow: 0 4px 15px rgba(168, 85, 247, 0.2);
        }
        .btn-preset-wash:active {
          transform: translateY(0);
        }

        .btn-warning-glow-wash {
          background: rgba(168, 85, 247, 0.1);
          border: 1px solid rgba(168, 85, 247, 0.3);
          color: var(--color-secondary);
          width: 100%;
        }
        .btn-warning-glow-wash:hover {
          background: var(--color-secondary);
          color: #fff;
          box-shadow: var(--shadow-neon-secondary);
        }
        .suggestion-item {
          transition: background-color 0.2s ease;
        }
        .suggestion-item:hover {
          background-color: rgba(255, 255, 255, 0.05) !important;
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
      {selectedFullPhoto && createPortal(
        <div style={styles.lightbox} onClick={() => setSelectedFullPhoto(null)}>
          <div style={styles.lightboxContent} onClick={(e) => e.stopPropagation()}>
            <img src={selectedFullPhoto} alt="Full Size" style={styles.lightboxImage} />
            <button style={styles.lightboxCloseBtn} onClick={() => setSelectedFullPhoto(null)}>
              &times;
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ADMIN EDIT BILLED CARWASH MODAL */}
      {editingBilledCarwash && createPortal(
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
            maxWidth: "650px",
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
                  ✏️ Editar Lavado Facturado / Historial
                </h3>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.85rem", color: "var(--color-primary)", fontWeight: "600" }}>
                  Carwash #{editingBilledCarwash.id} - Edición de Administrador
                </p>
              </div>
              <button 
                type="button"
                onClick={() => setEditingBilledCarwash(null)}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "1.4rem" }}
              >
                &times;
              </button>
            </div>

            <form onSubmit={(e) => {
              e.preventDefault();
              guardarBilledCarwashEdit(editingBilledCarwash);
            }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "16px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Nombre del Cliente:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledCarwash.cliente || ""}
                    onChange={(e) => setEditingBilledCarwash({ ...editingBilledCarwash, cliente: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Teléfono:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledCarwash.telefono || ""}
                    onChange={(e) => setEditingBilledCarwash({ ...editingBilledCarwash, telefono: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px", marginBottom: "16px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Placa:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledCarwash.vehiculo?.placa || ""}
                    onChange={(e) => setEditingBilledCarwash({
                      ...editingBilledCarwash,
                      vehiculo: { ...(editingBilledCarwash.vehiculo || {}), placa: e.target.value.toUpperCase() }
                    })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Marca:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledCarwash.vehiculo?.marca || ""}
                    onChange={(e) => setEditingBilledCarwash({
                      ...editingBilledCarwash,
                      vehiculo: { ...(editingBilledCarwash.vehiculo || {}), marca: e.target.value }
                    })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Línea / Modelo:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledCarwash.vehiculo?.linea || ""}
                    onChange={(e) => setEditingBilledCarwash({
                      ...editingBilledCarwash,
                      vehiculo: { ...(editingBilledCarwash.vehiculo || {}), linea: e.target.value }
                    })}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px", marginBottom: "16px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Tipo de Lavado:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingBilledCarwash.tipo || ""}
                    onChange={(e) => setEditingBilledCarwash({ ...editingBilledCarwash, tipo: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Precio Cobrado (Q):</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="input-field"
                    value={editingBilledCarwash.precio || 0}
                    onChange={(e) => setEditingBilledCarwash({ ...editingBilledCarwash, precio: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Comisión Lavadores (Q):</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="input-field"
                    value={editingBilledCarwash.comision || 0}
                    onChange={(e) => setEditingBilledCarwash({ ...editingBilledCarwash, comision: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div style={{ marginBottom: "16px" }}>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Lavador(es) Asignado(s):</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Ej. Luis, Carlos"
                  value={editingBilledCarwash.lavador || ""}
                  onChange={(e) => setEditingBilledCarwash({
                    ...editingBilledCarwash,
                    lavador: e.target.value,
                    lavadores: e.target.value.split(",").map(s => s.trim()).filter(Boolean)
                  })}
                />
              </div>

              <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => setEditingBilledCarwash(null)}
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

      {/* MODAL: EDIT ACTIVE WASH CLIENT / VEHICLE DETAILS */}
      {editingWashOrder && createPortal(
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(0, 0, 0, 0.75)",
          backdropFilter: "blur(6px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 99999,
          padding: "20px"
        }}>
          <div className="glass-panel" style={{
            width: "100%",
            maxWidth: "600px",
            maxHeight: "90vh",
            overflowY: "auto",
            padding: "24px",
            borderRadius: "16px",
            backgroundColor: "#111827",
            border: "1px solid rgba(255, 255, 255, 0.1)",
            boxShadow: "0 25px 50px rgba(0, 0, 0, 0.7)"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid rgba(255,255,255,0.08)", paddingBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <Pencil size={20} color="var(--color-secondary)" />
                <h3 style={{ fontSize: "1.2rem", fontWeight: "800", margin: 0, color: "#fff" }}>
                  Editar Datos del Lavado
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setEditingWashOrder(null)} 
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "1.4rem" }}
              >
                &times;
              </button>
            </div>

            <form onSubmit={guardarEdicionLavado} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Placa */}
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Placa</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <select
                    className="input-field"
                    value={editingWashOrder.platePrefix || "P"}
                    onChange={(e) => setEditingWashOrder({ ...editingWashOrder, platePrefix: e.target.value })}
                    style={{ width: "110px", padding: "8px" }}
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
                    className="input-field"
                    placeholder="123XYZ"
                    value={editingWashOrder.plateNumber || ""}
                    onChange={(e) => setEditingWashOrder({ ...editingWashOrder, plateNumber: e.target.value.toUpperCase() })}
                    style={{ flex: 1, textTransform: "uppercase" }}
                  />
                </div>
              </div>

              {/* Cliente y Telefono */}
              <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: "12px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Cliente *</label>
                  <input
                    type="text"
                    required
                    className="input-field"
                    value={editingWashOrder.cliente || ""}
                    onChange={(e) => setEditingWashOrder({ ...editingWashOrder, cliente: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Teléfono</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingWashOrder.telefono || ""}
                    onChange={(e) => setEditingWashOrder({ ...editingWashOrder, telefono: e.target.value })}
                  />
                </div>
              </div>

              {/* NIT y Facturacion */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "12px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>NIT</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingWashOrder.nit || ""}
                    onChange={(e) => setEditingWashOrder({ ...editingWashOrder, nit: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Nombre de Facturación</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingWashOrder.nombreFacturacion || ""}
                    onChange={(e) => setEditingWashOrder({ ...editingWashOrder, nombreFacturacion: e.target.value })}
                  />
                </div>
              </div>

              {/* Marca, Linea, Color */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Marca</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingWashOrder.marca || editingWashOrder.vehiculo?.marca || ""}
                    onChange={(e) => setEditingWashOrder({
                      ...editingWashOrder,
                      marca: e.target.value,
                      vehiculo: { ...(editingWashOrder.vehiculo || {}), marca: e.target.value }
                    })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Línea / Modelo</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingWashOrder.linea || editingWashOrder.vehiculo?.linea || ""}
                    onChange={(e) => setEditingWashOrder({
                      ...editingWashOrder,
                      linea: e.target.value,
                      vehiculo: { ...(editingWashOrder.vehiculo || {}), linea: e.target.value }
                    })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Color</label>
                  <input
                    type="text"
                    className="input-field"
                    value={editingWashOrder.color || editingWashOrder.vehiculo?.color || ""}
                    onChange={(e) => setEditingWashOrder({
                      ...editingWashOrder,
                      color: e.target.value,
                      vehiculo: { ...(editingWashOrder.vehiculo || {}), color: e.target.value }
                    })}
                  />
                </div>
              </div>

              {/* Tipo de Lavado */}
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>Tipo de Lavado</label>
                <input
                  type="text"
                  className="input-field"
                  value={editingWashOrder.tipo || ""}
                  onChange={(e) => setEditingWashOrder({ ...editingWashOrder, tipo: e.target.value })}
                />
              </div>

              {/* Botones */}
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingWashOrder(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ backgroundColor: "var(--color-secondary)", borderColor: "var(--color-secondary)" }}
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* CLIENT MULTI-VEHICLE SELECTION MODAL */}
      <ClientVehiclesModal 
        isOpen={clientVehiclesModalData.isOpen}
        clienteNombre={clientVehiclesModalData.clienteNombre}
        vehicles={clientVehiclesModalData.vehicles}
        onSelectVehicle={applySelectedVehicleCarwash}
        onClose={() => setClientVehiclesModalData({ isOpen: false, clienteNombre: "", vehicles: [] })}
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
  inputRow: {
    display: "flex",
    gap: "10px",
    width: "100%",
  },
  presetButtonsRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
    gap: "10px",
    width: "100%",
  },
  presetBtnRow: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "12px",
    borderRadius: "10px",
    color: "#fff",
    cursor: "pointer",
    transition: "all 0.2s ease",
    border: "1px solid",
    width: "100%",
  },
  submitBtn: {
    width: "100%",
    marginTop: "10px",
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
    background: "linear-gradient(135deg, #fff 60%, var(--color-secondary) 100%)",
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
    gap: "24px",
  },
  inputGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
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
  select: {
    paddingLeft: "42px",
  },
  presetSection: {
    display: "flex",
    flexDirection: "column",
  },
  presetButtons: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  presetDetails: {
    display: "flex",
    flexDirection: "column",
    flex: 1,
  },
  presetName: {
    fontSize: "0.95rem",
    fontWeight: "700",
  },
  presetPrice: {
    fontSize: "0.8rem",
    color: "var(--text-muted)",
    marginTop: "2px",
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
    color: "var(--color-secondary)",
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
  deleteBtn: {
    padding: "10px",
    borderRadius: "8px",
    background: "rgba(239, 68, 68, 0.05)",
    border: "1px solid rgba(239, 68, 68, 0.2)",
    color: "var(--color-danger)",
    cursor: "pointer",
    transition: "all 0.2s ease",
  },
  subTabs: {
    display: "flex",
    gap: "10px",
    borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
    paddingBottom: "10px",
    marginBottom: "20px",
  },
  subTabBtn: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "10px 20px",
    background: "transparent",
    border: "none",
    borderRadius: "8px",
    color: "var(--text-muted)",
    fontWeight: "600",
    fontSize: "0.9rem",
    cursor: "pointer",
    transition: "var(--transition-smooth)",
  },
  subTabActive: {
    color: "#fff",
    background: "rgba(255, 255, 255, 0.05)",
  },
  metricsRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "20px",
    width: "100%",
  },
  metricCard: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "20px",
    border: "1px solid rgba(255, 255, 255, 0.04)",
  },
  iconBg: {
    width: "44px",
    height: "44px",
    borderRadius: "10px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  metricInfo: {
    display: "flex",
    flexDirection: "column",
    textAlign: "left",
  },
  metricLabel: {
    fontSize: "0.75rem",
    fontWeight: "600",
    color: "var(--text-muted)",
  },
  metricValue: {
    fontSize: "1.25rem",
    fontWeight: "800",
    color: "#fff",
    marginTop: "2px",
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
    border: "1px solid rgba(255, 255, 255, 0.1)",
    boxShadow: "0 20px 40px rgba(0, 0, 0, 0.6)",
    overflowY: "auto",
  },
  modalHeader: {
    marginBottom: "20px",
    textAlign: "left",
    borderBottom: "1px solid rgba(255, 255, 255, 0.06)",
    paddingBottom: "12px",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
  },
};
