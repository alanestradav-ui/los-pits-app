import React from "react";
import { createPortal } from "react-dom";
import { formatMoney, formatDate } from "../utils/storage";

/* ================================================================
   📄 Detalle del documento que originó una cuenta por cobrar / pagar
   (orden de taller, lavado de carwash, ticket de cafetería / tienda,
   parqueo o compra). Solo lectura: no modifica ningún dato.
   ================================================================ */

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const mismoId = (a, b) => a !== undefined && a !== null && b !== undefined && b !== null && String(a) === String(b);
const mismoDia = (a, b) => {
  if (!a || !b) return false;
  const da = new Date(a), db = new Date(b);
  if (isNaN(da) || isNaN(db)) return String(a).slice(0, 10) === String(b).slice(0, 10);
  return Math.abs(da.getTime() - db.getTime()) < 36 * 3600 * 1000;
};
const lista = (x) => (Array.isArray(x) ? x : []);

const MODULOS = {
  taller: { titulo: "Orden de Taller", icono: "🔧" },
  carwash: { titulo: "Orden de Carwash", icono: "🧼" },
  cafeteria: { titulo: "Consumo de Cafetería", icono: "☕" },
  tienda: { titulo: "Venta de Tienda", icono: "🛒" },
  parqueo: { titulo: "Ticket de Parqueo", icono: "🅿️" },
  compra: { titulo: "Compra / Gasto", icono: "🧾" }
};

/**
 * Busca el documento de origen de una cuenta.
 * Usa cuenta.origen = { modulo, id } si existe; si no, lo deduce del concepto.
 */
export const resolverOrigenCuenta = (cuenta, tipo, fuentes = {}) => {
  if (!cuenta) return null;
  const ordenes = lista(fuentes.ordenes);
  const carwash = lista(fuentes.carwash);
  const cafeteriaSales = lista(fuentes.cafeteriaSales);
  const tiendaSales = lista(fuentes.tiendaSales);
  const parkingHistory = lista(fuentes.parkingHistory);
  const compras = lista(fuentes.compras);

  const buscar = (modulo, id) => {
    if (id === undefined || id === null || id === "") return null;
    const src = { taller: ordenes, carwash, cafeteria: cafeteriaSales, tienda: tiendaSales, parqueo: parkingHistory, compra: compras }[modulo];
    const doc = lista(src).find(d => d && mismoId(d.id, id));
    return doc ? { modulo, doc } : null;
  };

  // 1. Enlace directo guardado en la cuenta
  if (cuenta.origen && cuenta.origen.modulo) {
    const r = buscar(cuenta.origen.modulo, cuenta.origen.id);
    if (r) return r;
  }

  const concepto = String(cuenta.concepto || "");
  let m;

  // 2. Deducción por el concepto
  if ((m = concepto.match(/Taller Orden #(\S+)/i))) { const r = buscar("taller", m[1]); if (r) return r; }
  if ((m = concepto.match(/Carwash Orden #(\S+)/i))) {
    const r = buscar("carwash", m[1]);
    if (r) return r;
    if (tipo === "pagar") { const r2 = buscar("taller", m[1]); if (r2) return r2; }
  }
  if ((m = concepto.match(/Cafeter\S{1,3}a Ticket #(\S+)/i))) { const r = buscar("cafeteria", m[1]); if (r) return r; }
  if ((m = concepto.match(/Tienda Ticket #(\S+)/i))) { const r = buscar("tienda", m[1]); if (r) return r; }
  if ((m = concepto.match(/Parking Ticket #(\S+)(?:\s*-\s*Placa\s+(\S+))?/i))) {
    const placa = norm(m[2] || "");
    const cands = parkingHistory.filter(p => p && (!placa || norm(p.placa) === placa));
    if (cands.length) {
      const ref = new Date(cuenta.fecha || 0).getTime();
      const mejor = [...cands].sort((a, b) =>
        Math.abs(new Date(a.horaSalida || 0).getTime() - ref) - Math.abs(new Date(b.horaSalida || 0).getTime() - ref))[0];
      if (mejor) return { modulo: "parqueo", doc: mejor };
    }
  }
  if ((m = concepto.match(/\(Orden #(\S+?)\)/i))) { const r = buscar("taller", m[1]); if (r) return r; }

  // 3. Compras a crédito (cuentas por pagar)
  if (tipo === "pagar") {
    const prov = norm(cuenta.proveedor);
    const total = num(cuenta.total);
    const conceptoCompra = norm(concepto.replace(/^Compra:\s*/i, "").replace(/\s*\((Gasto Gral\.|Herramienta|Insumo)\)\s*$/i, ""));
    const cands = compras.filter(c => c && norm(c.proveedor) === prov && Math.abs(num(c.total) - total) < 0.01);
    const exacta = cands.find(c => conceptoCompra && norm(c.concepto) === conceptoCompra) ||
      cands.find(c => mismoDia(c.fecha, cuenta.fecha)) ||
      (cands.length === 1 ? cands[0] : null);
    if (exacta) return { modulo: "compra", doc: exacta };
  }

  return null;
};

/* ---------- Bloques visuales ---------- */
const s = {
  overlay: { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.78)", backdropFilter: "blur(4px)", zIndex: 1200, display: "flex", alignItems: "center", justifyContent: "center", padding: "12px" },
  panel: { width: "96%", maxWidth: "860px", maxHeight: "calc(var(--alto-app, 100vh) - 24px)", overflowY: "auto", padding: "22px", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px", boxShadow: "0 20px 40px rgba(0,0,0,0.6)", textAlign: "left", boxSizing: "border-box" },
  seccion: { marginTop: "14px", padding: "12px 14px", borderRadius: "10px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" },
  secTitulo: { fontSize: "0.8rem", fontWeight: 800, color: "#93c5fd", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "8px 14px" },
  etiqueta: { fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600 },
  valor: { fontSize: "0.88rem", color: "#fff", fontWeight: 600, wordBreak: "break-word" },
  fila: { display: "flex", justifyContent: "space-between", gap: "10px", padding: "6px 0", borderBottom: "1px dashed rgba(255,255,255,0.07)", fontSize: "0.85rem", flexWrap: "wrap" }
};

const Dato = ({ label, value }) => {
  if (value === undefined || value === null || value === "" || (typeof value === "number" && isNaN(value))) return null;
  return (
    <div>
      <div style={s.etiqueta}>{label}</div>
      <div style={s.valor}>{value}</div>
    </div>
  );
};

const Seccion = ({ titulo, children }) => (
  <div style={s.seccion}>
    <div style={s.secTitulo}>{titulo}</div>
    {children}
  </div>
);

const Renglones = ({ titulo, items, mostrarPrecios = true }) => {
  const filas = lista(items).filter(Boolean);
  if (filas.length === 0) return null;
  return (
    <Seccion titulo={titulo}>
      {filas.map((it, i) => (
        <div key={i} style={s.fila}>
          <span style={{ color: "#e5e7eb", minWidth: 0, flex: "1 1 200px" }}>
            {it.qty !== undefined && it.qty !== null && it.qty !== "" ? <strong>{it.qty}x </strong> : null}
            {it.desc}
            {it.extra ? <span style={{ color: "var(--text-muted)" }}> · {it.extra}</span> : null}
          </span>
          {mostrarPrecios && it.monto !== undefined && (
            <span style={{ color: "#fff", fontWeight: 700, whiteSpace: "nowrap" }}>
              {it.unit !== undefined && it.qty > 1 ? <span style={{ color: "var(--text-muted)", fontWeight: 500 }}>{formatMoney(it.unit)} c/u · </span> : null}
              {formatMoney(it.monto)}
            </span>
          )}
        </div>
      ))}
    </Seccion>
  );
};

const textoVehiculo = (d) => {
  if (!d) return "";
  const v = d.vehiculo;
  if (v && typeof v === "object") return [v.marca, v.linea, v.anio || d.anio, v.color].filter(Boolean).join(" ") + (v.placa ? ` (${v.placa})` : "");
  if (typeof v === "string" && v.trim()) return v;
  return [d.marca, d.linea, d.anio].filter(Boolean).join(" ") + (d.placa ? ` (${d.placa})` : "");
};

const BloqueCliente = ({ d }) => (
  <Seccion titulo="👤 Cliente">
    <div style={s.grid}>
      <Dato label="Nombre" value={d.cliente} />
      <Dato label="Teléfono" value={d.telefono} />
      <Dato label="NIT" value={d.nit} />
      <Dato label="Facturar a" value={d.nombreFacturacion && d.nombreFacturacion !== d.cliente ? d.nombreFacturacion : ""} />
    </div>
  </Seccion>
);

const BloquePago = ({ d }) => {
  if (!d.formaPagoDesc && !d.cajero) return null;
  return (
    <Seccion titulo="💳 Cobro">
      <div style={s.grid}>
        <Dato label="Forma de pago" value={d.formaPagoDesc} />
        <Dato label="Cajero" value={d.cajero} />
      </div>
    </Seccion>
  );
};

/* ---------- Detalle por tipo de documento ---------- */
const DetalleTaller = ({ d }) => {
  const p = d.presupuesto || {};
  const labor = lista(p.labor).map(x => ({ desc: x.desc, monto: num(x.price) }));
  const parts = lista(p.parts).map(x => ({ qty: num(x.qty) || 1, desc: x.desc || x.name, extra: x.brand, unit: num(x.salePrice ?? x.price), monto: (num(x.qty) || 1) * num(x.salePrice ?? x.price) }));
  const insumos = lista(p.insumos).map(x => ({ qty: num(x.qty) || 1, desc: x.desc || x.name, unit: num(x.salePrice), monto: (num(x.qty) || 1) * num(x.salePrice) }));
  const tools = lista(p.tools).map(x => ({ qty: num(x.qty) || 1, desc: x.desc || x.name, unit: num(x.price), monto: (num(x.qty) || 1) * num(x.price) }));
  const services = lista(p.services).map(x => ({ desc: x.desc || x.name, extra: x.provider || x.proveedor, monto: num(x.price) }));
  const subtotal = [...labor, ...parts, ...insumos, ...tools, ...services].reduce((a, x) => a + num(x.monto), 0);
  let descuento = 0;
  if (p.discountType === "fixed" && num(p.discountFixed) > 0) descuento = Math.min(subtotal, num(p.discountFixed));
  else if (num(p.discount) > 0) descuento = subtotal * (num(p.discount) / 100);
  const anticipos = lista(d.anticipos);
  const totalAnt = anticipos.reduce((a, x) => a + num(x.monto), 0);

  return (
    <>
      <BloqueCliente d={d} />
      <Seccion titulo="🚗 Vehículo">
        <div style={s.grid}>
          <Dato label="Vehículo" value={textoVehiculo(d)} />
          <Dato label="Placa" value={d.placa} />
          <Dato label="Color" value={d.color} />
          <Dato label="Kilometraje" value={d.kilometraje} />
          <Dato label="Chasis / VIN" value={d.chasis} />
        </div>
      </Seccion>
      <Seccion titulo="🛠️ Servicio">
        <div style={s.grid}>
          <Dato label="Motivo de ingreso" value={d.motivoIngreso || d.trabajo} />
          <Dato label="Mecánico" value={d.mecanico} />
          <Dato label="Estado" value={d.estado} />
          <Dato label="Recibido por" value={d.creadoPor} />
        </div>
        {d.diagnostico && <div style={{ marginTop: "8px" }}><Dato label="Diagnóstico" value={typeof d.diagnostico === "string" ? d.diagnostico : JSON.stringify(d.diagnostico)} /></div>}
      </Seccion>
      <Renglones titulo="Mano de obra" items={labor} />
      <Renglones titulo="Repuestos" items={parts} />
      <Renglones titulo="Insumos" items={insumos} />
      <Renglones titulo="Herramienta especial / torno" items={tools} />
      <Renglones titulo="Servicios externos" items={services} />
      {(subtotal > 0 || num(d.total) > 0) && (
        <Seccion titulo="💰 Totales">
          {subtotal > 0 && <div style={s.fila}><span>Subtotal</span><strong>{formatMoney(subtotal)}</strong></div>}
          {descuento > 0 && <div style={{ ...s.fila, color: "#f87171" }}><span>Descuento</span><strong>-{formatMoney(descuento)}</strong></div>}
          <div style={{ ...s.fila, fontSize: "1rem" }}><span style={{ fontWeight: 800 }}>Total de la orden</span><strong style={{ color: "var(--color-primary)" }}>{formatMoney(num(d.total) || Math.max(0, subtotal - descuento))}</strong></div>
          {totalAnt > 0 && <div style={{ ...s.fila, color: "#34d399" }}><span>Anticipos recibidos</span><strong>-{formatMoney(totalAnt)}</strong></div>}
        </Seccion>
      )}
      {anticipos.length > 0 && (
        <Renglones titulo="Anticipos" items={anticipos.map(a => ({ desc: `${formatDate(a.fecha)} · ${String(a.metodoPago || a.metodo || "").toUpperCase()}`, extra: a.notas || a.referencia, monto: num(a.monto) }))} />
      )}
      {d.notasPresupuesto && <Seccion titulo="📝 Notas del presupuesto"><div style={{ ...s.valor, whiteSpace: "pre-wrap", fontWeight: 500 }}>{d.notasPresupuesto}</div></Seccion>}
      {d.notas && <Seccion titulo="📝 Notas"><div style={{ ...s.valor, whiteSpace: "pre-wrap", fontWeight: 500 }}>{d.notas}</div></Seccion>}
      <BloquePago d={d} />
    </>
  );
};

const DetalleCarwash = ({ d }) => {
  const items = [];
  if (num(d.precioBase) > 0 || d.tipo) items.push({ desc: d.tipo || "Lavado", monto: num(d.precioBase) || (lista(d.accesoriosCargados).length || d.trabajoAdicionalNombre ? undefined : num(d.precio)) });
  if (d.trabajoAdicionalNombre || num(d.trabajoAdicionalPrecio) > 0) items.push({ desc: d.trabajoAdicionalNombre || "Servicio adicional", monto: num(d.trabajoAdicionalPrecio) });
  const acc = lista(d.accesoriosCargados).map(x => ({ qty: num(x.qty) || 1, desc: x.name, unit: num(x.salePrice), monto: (num(x.qty) || 1) * num(x.salePrice) }));
  return (
    <>
      <BloqueCliente d={d} />
      <Seccion titulo="🚗 Vehículo">
        <div style={s.grid}>
          <Dato label="Vehículo" value={textoVehiculo(d)} />
          <Dato label="Kilometraje" value={d.kilometraje} />
        </div>
      </Seccion>
      <Seccion titulo="🧼 Lavado">
        <div style={s.grid}>
          <Dato label="Tipo de lavado" value={d.tipo} />
          <Dato label="Lavador(es)" value={d.lavador || lista(d.lavadores).join(", ")} />
          <Dato label="Estado" value={d.estado} />
          <Dato label="Recibido por" value={d.creadoPor} />
        </div>
      </Seccion>
      <Renglones titulo="Servicios" items={items.filter(x => x.monto !== undefined)} />
      <Renglones titulo="Accesorios / productos" items={acc} />
      <Seccion titulo="💰 Total">
        <div style={{ ...s.fila, fontSize: "1rem" }}><span style={{ fontWeight: 800 }}>Total del lavado</span><strong style={{ color: "var(--color-primary)" }}>{formatMoney(num(d.precio))}</strong></div>
      </Seccion>
      <BloquePago d={d} />
    </>
  );
};

const DetalleVenta = ({ d }) => {
  const items = lista(d.items).map(x => ({ qty: num(x.qty) || 1, desc: x.name, extra: x.presentation, unit: num(x.salePrice), monto: (num(x.qty) || 1) * num(x.salePrice) }));
  return (
    <>
      <BloqueCliente d={d} />
      <Renglones titulo="Productos consumidos" items={items} />
      <Seccion titulo="💰 Total">
        <div style={{ ...s.fila, fontSize: "1rem" }}><span style={{ fontWeight: 800 }}>Total</span><strong style={{ color: "var(--color-primary)" }}>{formatMoney(num(d.total))}</strong></div>
      </Seccion>
      <BloquePago d={d} />
    </>
  );
};

const DetalleParqueo = ({ d }) => (
  <>
    <BloqueCliente d={d} />
    <Seccion titulo="🅿️ Estadía">
      <div style={s.grid}>
        <Dato label="Placa" value={d.placa} />
        <Dato label="Vehículo" value={[d.marca, d.linea].filter(Boolean).join(" ")} />
        <Dato label="Ingreso" value={d.horaIngreso ? new Date(d.horaIngreso).toLocaleString("es-GT") : ""} />
        <Dato label="Salida" value={d.horaSalida ? new Date(d.horaSalida).toLocaleString("es-GT") : ""} />
        <Dato label="Tiempo" value={d.minutos ? `${d.minutos} min` : ""} />
        <Dato label="Total" value={formatMoney(num(d.total))} />
      </div>
    </Seccion>
    <BloquePago d={d} />
  </>
);

const DetalleCompra = ({ d }) => {
  const inv = d.detallesInventario;
  return (
    <>
      <Seccion titulo="🧾 Compra">
        <div style={s.grid}>
          <Dato label="Concepto" value={d.concepto} />
          <Dato label="Proveedor" value={d.proveedor} />
          <Dato label="Fecha" value={d.fecha ? formatDate(d.fecha) : ""} />
          <Dato label="Total" value={formatMoney(num(d.total))} />
          <Dato label="Forma de pago" value={d.formaPago ? String(d.formaPago).toUpperCase() : ""} />
          <Dato label="Módulo" value={d.modulo} />
          <Dato label="Tipo de gasto" value={d.tipoGasto} />
          <Dato label="Categoría" value={d.categoria} />
          <Dato label="Registrado por" value={d.registradoPor} />
        </div>
      </Seccion>
      {inv && (
        <Seccion titulo="📦 Cargado a inventario">
          <div style={s.grid}>
            <Dato label="Artículo" value={inv.nombre || inv.name} />
            <Dato label="Código" value={inv.codigo || inv.code} />
            <Dato label="Cantidad" value={inv.cantidad ?? inv.qty} />
            <Dato label="Costo unitario" value={inv.precioCompra !== undefined ? formatMoney(num(inv.precioCompra)) : ""} />
            <Dato label="Precio de venta" value={inv.precioVenta !== undefined ? formatMoney(num(inv.precioVenta)) : ""} />
            <Dato label="Inventario destino" value={inv.inventarioDestino} />
          </div>
        </Seccion>
      )}
      {lista(d.fotos).length > 0 && (
        <Seccion titulo="📷 Comprobantes">
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {lista(d.fotos).slice(0, 8).map((f, i) => {
              const src = typeof f === "string" ? f : (f && (f.base64 || f.url));
              return src ? <img key={i} src={src} alt={`Comprobante ${i + 1}`} style={{ width: "110px", height: "110px", objectFit: "cover", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.1)" }} /> : null;
            })}
          </div>
        </Seccion>
      )}
    </>
  );
};

/* ---------- Ventana principal ---------- */
export default function DetalleOrigenCuenta({ cuenta, tipo, fuentes, onClose }) {
  if (!cuenta) return null;
  const origen = resolverOrigenCuenta(cuenta, tipo, fuentes);
  const info = origen ? MODULOS[origen.modulo] : null;
  const d = origen ? origen.doc : null;
  const pagos = lista(cuenta.pagos);
  const nombre = tipo === "cobrar" ? cuenta.cliente : cuenta.proveedor;

  const contenido = (
    <div style={s.overlay} onClick={onClose}>
      <div className="glass-panel" style={s.panel} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", borderBottom: "1px solid rgba(255,255,255,0.08)", paddingBottom: "12px" }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontSize: "1.25rem", fontWeight: 800, color: "#fff", margin: 0 }}>
              {info ? `${info.icono} ${info.titulo}` : "📄 Detalle de la cuenta"}
              {d && d.id !== undefined ? <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}> · #{String(d.id)}</span> : null}
            </h2>
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "4px" }}>
              {d && (d.fecha || d.horaSalida) ? `Fecha: ${formatDate(d.fecha || d.horaSalida)} · ` : ""}{tipo === "cobrar" ? "Cliente" : "Proveedor"}: {nombre || "—"}
            </div>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} style={{ padding: "6px 12px" }}>✕ Cerrar</button>
        </div>

        {/* Resumen de la cuenta */}
        <Seccion titulo={tipo === "cobrar" ? "💰 Lo que debe" : "💸 Lo que se debe"}>
          <div style={s.grid}>
            <Dato label="Concepto" value={cuenta.concepto} />
            <Dato label="Total a crédito" value={formatMoney(num(cuenta.total))} />
            <Dato label={tipo === "cobrar" ? "Abonado" : "Pagado"} value={formatMoney(pagos.reduce((a, p) => a + num(p.monto), 0))} />
            <Dato label="Saldo pendiente" value={formatMoney(num(cuenta.saldo))} />
            <Dato label="Registrada" value={cuenta.fecha ? formatDate(cuenta.fecha) : ""} />
            <Dato label="Estado" value={cuenta.estado} />
          </div>
        </Seccion>

        {!origen && (
          <div style={{ ...s.seccion, borderColor: "rgba(245,158,11,0.35)", background: "rgba(245,158,11,0.08)", color: "#fbbf24", fontSize: "0.85rem" }}>
            No se encontró la orden o documento de origen de esta cuenta (puede ser una cuenta registrada manualmente o un documento que ya fue eliminado). Se muestra solo la información de la cuenta.
          </div>
        )}

        {origen && origen.modulo === "taller" && <DetalleTaller d={d} />}
        {origen && origen.modulo === "carwash" && <DetalleCarwash d={d} />}
        {origen && (origen.modulo === "cafeteria" || origen.modulo === "tienda") && <DetalleVenta d={d} />}
        {origen && origen.modulo === "parqueo" && <DetalleParqueo d={d} />}
        {origen && origen.modulo === "compra" && <DetalleCompra d={d} />}

        {pagos.length > 0 && (
          <Renglones
            titulo={tipo === "cobrar" ? "Historial de abonos" : "Historial de pagos"}
            items={pagos.map(p => ({ desc: `${formatDate(p.fecha)} · ${String(p.metodo || "").toUpperCase()}${p.abonoGeneral ? " (abono general)" : ""}`, extra: p.registradoPor, monto: num(p.monto) }))}
          />
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16px" }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(contenido, document.body) : contenido;
}

