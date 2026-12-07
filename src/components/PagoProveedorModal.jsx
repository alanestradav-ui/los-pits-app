import React, { useState } from "react";
import { createPortal } from "react-dom";
import { formatMoney } from "../utils/storage";

/* 💸 Pago / anticipo / crédito al proveedor de un repuesto o servicio externo del presupuesto */

const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

export const costoItemProveedor = (item, seccion) =>
  seccion === "parts" ? (num(item?.qty) || 1) * num(item?.purchasePrice) : num(item?.purchasePrice ?? item?.cost);

export const pagadoItemProveedor = (item) =>
  (Array.isArray(item?.pagos) ? item.pagos : []).reduce((s, p) => s + num(p.monto), 0);

export default function PagoProveedorModal({ item, seccion, orden, onConfirmar, onClose }) {
  const costo = costoItemProveedor(item, seccion);
  const pagado = pagadoItemProveedor(item);
  const saldo = Math.max(0, Math.round((costo - pagado) * 100) / 100);
  const [tipo, setTipo] = useState(pagado > 0 ? "pago" : "pago");
  const [proveedor, setProveedor] = useState(item?.proveedor || (seccion === "parts" ? item?.brand || "" : ""));
  const [monto, setMonto] = useState(saldo > 0 ? String(saldo) : "");
  const [metodo, setMetodo] = useState("efectivo");
  const [nota, setNota] = useState("");

  const confirmar = (e) => {
    e.preventDefault();
    const m = Math.round(num(monto) * 100) / 100;
    if (m <= 0) { alert("Ingresa un monto válido mayor a 0."); return; }
    if (!proveedor.trim()) { alert("Indica el nombre del proveedor."); return; }
    if (costo > 0 && m > saldo + 0.009) {
      if (!window.confirm(`El monto (${formatMoney(m)}) es mayor que el saldo pendiente con el proveedor (${formatMoney(saldo)}). ¿Registrarlo de todas formas?`)) return;
    }
    onConfirmar && onConfirmar({ tipo, proveedor: proveedor.trim(), monto: m, metodo, nota: nota.trim() });
  };

  const lbl = { display: "block", fontSize: "0.8rem", fontWeight: 600, color: "var(--text-muted)", marginBottom: "5px" };
  const opciones = [
    { v: "pago", t: "✅ Pagado", d: "Se pagó al proveedor (completo o el saldo)" },
    { v: "anticipo", t: "💵 Anticipo", d: "Se le dio un adelanto al proveedor" },
    { v: "credito", t: "📋 A crédito", d: "Se pagará después (cuenta por pagar)" }
  ];

  const contenido = (
    <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.78)", zIndex: 1300, display: "flex", alignItems: "center", justifyContent: "center", padding: "12px" }} onClick={onClose}>
      <form className="glass-panel" onClick={(e) => e.stopPropagation()} onSubmit={confirmar}
        style={{ width: "96%", maxWidth: "500px", maxHeight: "calc(var(--alto-app, 100vh) - 24px)", overflowY: "auto", padding: "20px", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "16px", textAlign: "left", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "12px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 800, color: "#fff" }}>💸 Pago al proveedor</h3>
          <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "var(--text-muted)", wordBreak: "break-word" }}>
            {seccion === "parts" ? `${item?.qty || 1}x ` : ""}{item?.desc} · Orden de {orden?.cliente || "cliente"} {orden?.placa ? `(${orden.placa})` : ""}
          </p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", fontSize: "0.78rem" }}>
          <div style={{ padding: "8px", borderRadius: "8px", background: "rgba(255,255,255,0.04)" }}><div style={{ color: "var(--text-muted)" }}>Costo</div><strong style={{ color: "#fff" }}>{formatMoney(costo)}</strong></div>
          <div style={{ padding: "8px", borderRadius: "8px", background: "rgba(16,185,129,0.08)" }}><div style={{ color: "var(--text-muted)" }}>Pagado</div><strong style={{ color: "#34d399" }}>{formatMoney(pagado)}</strong></div>
          <div style={{ padding: "8px", borderRadius: "8px", background: "rgba(245,158,11,0.08)" }}><div style={{ color: "var(--text-muted)" }}>Saldo</div><strong style={{ color: "#fbbf24" }}>{formatMoney(saldo)}</strong></div>
        </div>
        {costo <= 0 && (
          <div style={{ fontSize: "0.76rem", color: "#fbbf24" }}>⚠️ Este concepto no tiene costo de compra registrado. Puedes registrar el pago igual, pero te recomiendo anotar el costo en el presupuesto.</div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {opciones.map(o => (
            <label key={o.v} style={{ display: "flex", gap: "8px", alignItems: "flex-start", padding: "8px 10px", borderRadius: "8px", cursor: "pointer", border: `1px solid ${tipo === o.v ? "var(--color-primary)" : "rgba(255,255,255,0.08)"}`, background: tipo === o.v ? "rgba(59,130,246,0.12)" : "transparent" }}>
              <input type="radio" name="tipoPagoProveedor" checked={tipo === o.v} onChange={() => setTipo(o.v)} style={{ marginTop: "3px" }} />
              <span><strong style={{ color: "#fff", fontSize: "0.85rem" }}>{o.t}</strong><br /><span style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>{o.d}</span></span>
            </label>
          ))}
        </div>
        <div>
          <label style={lbl}>Proveedor *</label>
          <input className="input-field" value={proveedor} onChange={(e) => setProveedor(e.target.value)} placeholder="Ej. Repuestos El Amigo" style={{ width: "100%" }} />
        </div>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 140px" }}>
            <label style={lbl}>Monto (Q) *</label>
            <input type="number" step="any" min="0.01" className="input-field" value={monto} onChange={(e) => setMonto(e.target.value)} style={{ width: "100%", fontWeight: 700 }} />
          </div>
          {tipo !== "credito" && (
            <div style={{ flex: "1 1 140px" }}>
              <label style={lbl}>Método de pago</label>
              <select className="input-field" value={metodo} onChange={(e) => setMetodo(e.target.value)} style={{ width: "100%" }}>
                <option value="efectivo">💵 Efectivo</option>
                <option value="transferencia">📱 Transferencia</option>
                <option value="tarjeta">💳 Tarjeta</option>
                <option value="cheque">🏦 Cheque</option>
              </select>
            </div>
          )}
        </div>
        <div>
          <label style={lbl}>Nota (opcional)</label>
          <input className="input-field" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Factura #123 / Boleta" style={{ width: "100%" }} />
        </div>
        <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
          {tipo === "credito"
            ? "Se creará una cuenta por pagar al proveedor, enlazada a esta orden."
            : "Se registrará como salida de dinero en Compras y Gastos, enlazada a esta orden. No se resta dos veces en el Estado de Resultados (el costo ya se cuenta en la orden)."}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary">Registrar</button>
        </div>
      </form>
    </div>
  );
  return createPortal(contenido, document.body);
}
