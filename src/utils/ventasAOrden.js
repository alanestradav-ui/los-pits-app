// src/utils/ventasAOrden.js
// Cargar ventas de Cafetería / Tienda a una orden abierta de Taller o Carwash.
// El inventario se descuenta al cargar; la orden lo cobra al entregarse.

const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

/** ¿La orden de taller sigue abierta? */
export const esOrdenTallerAbierta = (o) => {
  if (!o || o.eliminado) return false;
  const e = String(o.estado || "").toLowerCase();
  return e !== "entregado" && !e.includes("cancel") && !e.includes("no autoriz");
};

/** ¿El lavado sigue abierto? (los lavados que vienen del taller se cobran en el taller) */
export const esLavadoAbierto = (c) => {
  if (!c || c.eliminado || c.tallerOrderId) return false;
  const e = String(c.estado || "").toLowerCase();
  return e !== "entregado" && !e.includes("cancel");
};

export const placaDe = (o) => String(o?.placa || o?.vehiculo?.placa || "").toUpperCase();

/** Lista de órdenes abiertas (taller y carwash) para elegir dónde cargar la venta. */
export const ordenesAbiertas = (ordenes = [], carwash = []) => {
  const taller = (Array.isArray(ordenes) ? ordenes : []).filter(esOrdenTallerAbierta).map(o => ({
    modulo: "taller",
    id: o.id,
    cliente: o.cliente || "Cliente",
    telefono: o.telefono || "",
    placa: placaDe(o),
    vehiculo: [o.marca, o.linea].filter(Boolean).join(" ") || (typeof o.vehiculo === "string" ? o.vehiculo : ""),
    estado: o.estado || "",
    fecha: o.fecha || ""
  }));
  const lavados = (Array.isArray(carwash) ? carwash : []).filter(esLavadoAbierto).map(c => ({
    modulo: "carwash",
    id: c.id,
    cliente: c.cliente || "Cliente",
    telefono: c.telefono || "",
    placa: placaDe(c),
    vehiculo: [c.vehiculo?.marca, c.vehiculo?.linea].filter(Boolean).join(" "),
    estado: c.estado || "",
    fecha: c.fecha || ""
  }));
  return [...taller, ...lavados].sort((a, b) => new Date(b.fecha || 0) - new Date(a.fecha || 0));
};

/** Total del presupuesto de taller con la misma fórmula que "Guardar Presupuesto". */
export const totalPresupuestoTaller = (p) => {
  if (!p) return 0;
  const labor = (p.labor || []).reduce((s, i) => s + num(i?.price), 0);
  const parts = (p.parts || []).reduce((s, i) => s + num(i?.qty) * num(i?.salePrice), 0);
  const insumos = (p.insumos || []).reduce((s, i) => s + num(i?.qty) * num(i?.salePrice), 0);
  const tools = (p.tools || []).reduce((s, i) => s + num(i?.qty) * num(i?.price), 0);
  const services = (p.services || []).reduce((s, i) => s + num(i?.price), 0);
  const sub = labor + parts + insumos + tools + services;
  let desc = 0;
  if (p.discountType === "fixed") desc = Math.min(sub, num(p.discountFixed));
  else if (num(p.discount) > 0) desc = sub * (num(p.discount) / 100);
  return Math.round(Math.max(0, sub - desc) * 100) / 100;
};

/**
 * Agrega los productos a la orden destino.
 * items: [{ name, qty, salePrice, purchasePrice, code, brand, presentation, source, originalId }]
 * origen: "cafeteria" | "tienda"
 */
export const cargarItemsAOrden = ({ destino, items, origen, usuario, setOrdenes, setCarwash }) => {
  const ahora = new Date().toISOString();
  const ref = `venta_${origen}_${Date.now()}`;
  const lista = (items || []).filter(i => i && num(i.qty) > 0);
  if (!destino || lista.length === 0) return false;

  if (destino.modulo === "taller") {
    if (typeof setOrdenes !== "function") return false;
    const nuevas = lista.map(i => ({
      desc: i.name,
      brand: i.brand || "",
      code: i.code && !/N\/A$/.test(i.code) ? i.code : "",
      qty: num(i.qty),
      salePrice: num(i.salePrice),
      price: num(i.salePrice),
      purchasePrice: num(i.purchasePrice),
      isAccessory: i.source === "accesorios",
      inventarioDescontado: true,
      origenVenta: origen,
      fuenteInventario: i.source || origen,
      ventaRef: ref,
      cargadoPor: usuario || "",
      fechaCarga: ahora
    }));
    setOrdenes(prev => (Array.isArray(prev) ? prev : []).map(o => {
      if (String(o.id) !== String(destino.id)) return o;
      const tienePresupuesto = !!o.presupuesto;
      const presupuesto = tienePresupuesto
        ? { ...o.presupuesto, parts: [...(o.presupuesto.parts || []), ...nuevas] }
        : { labor: [], parts: nuevas, services: [], insumos: [], tools: [], discount: 0 };
      const agregado = nuevas.reduce((s, p) => s + p.qty * p.salePrice, 0);
      const total = tienePresupuesto ? totalPresupuestoTaller(presupuesto) : Math.round((num(o.total) + agregado) * 100) / 100;
      return { ...o, presupuesto, total, updatedAt: ahora };
    }));
    return true;
  }

  if (destino.modulo === "carwash") {
    if (typeof setCarwash !== "function") return false;
    const nuevas = lista.map((i, n) => ({
      id: `${ref}_${n}`,
      name: i.name,
      code: i.code || "",
      qty: num(i.qty),
      salePrice: num(i.salePrice),
      purchasePrice: num(i.purchasePrice),
      presentation: i.presentation || "",
      inventarioDescontado: true,
      origenVenta: origen,
      fuenteInventario: i.source || origen,
      ventaRef: ref,
      cargadoPor: usuario || "",
      fechaCarga: ahora
    }));
    const agregado = nuevas.reduce((s, a) => s + a.qty * a.salePrice, 0);
    setCarwash(prev => (Array.isArray(prev) ? prev : []).map(c => {
      if (String(c.id) !== String(destino.id)) return c;
      return {
        ...c,
        accesoriosCargados: [...(Array.isArray(c.accesoriosCargados) ? c.accesoriosCargados : []), ...nuevas],
        precio: Math.round((num(c.precio) + agregado) * 100) / 100,
        updatedAt: ahora
      };
    }));
    return true;
  }
  return false;
};
