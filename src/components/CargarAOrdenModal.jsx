import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ordenesAbiertas } from "../utils/ventasAOrden";

/* 🔗 Ventana para elegir la orden abierta (Taller / Carwash) a la que se cargará la venta */
export default function CargarAOrdenModal({ ordenes = [], carwash = [], onSeleccionar, onClose }) {
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("todas");
  const lista = useMemo(() => ordenesAbiertas(ordenes, carwash), [ordenes, carwash]);
  const q = busqueda.toLowerCase().trim();
  const visibles = lista.filter(o =>
    (filtro === "todas" || o.modulo === filtro) &&
    (!q || [o.cliente, o.placa, o.vehiculo, o.telefono, String(o.id)].some(v => String(v || "").toLowerCase().includes(q)))
  );

  const contenido = (
    <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)", zIndex: 1150, display: "flex", alignItems: "center", justifyContent: "center", padding: "12px" }} onClick={onClose}>
      <div className="glass-panel" onClick={(e) => e.stopPropagation()} style={{ width: "96%", maxWidth: "620px", maxHeight: "calc(var(--alto-app, 100vh) - 24px)", display: "flex", flexDirection: "column", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px", overflow: "hidden", textAlign: "left", boxSizing: "border-box" }}>
        <div style={{ padding: "16px 18px", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 800, color: "#fff" }}>🔗 Cargar a una orden abierta</h3>
            <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "var(--text-muted)" }}>Los productos se agregarán a la orden y se cobrarán al entregar el vehículo.</p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} style={{ padding: "6px 12px" }}>✕</button>
        </div>
        <div style={{ padding: "12px 18px", display: "flex", gap: "8px", flexWrap: "wrap", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <input className="input-field" autoFocus placeholder="Buscar por cliente, placa o teléfono..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} style={{ flex: "1 1 220px" }} />
          <select className="input-field" value={filtro} onChange={(e) => setFiltro(e.target.value)} style={{ flex: "0 1 150px" }}>
            <option value="todas">Todas</option>
            <option value="taller">🔧 Taller</option>
            <option value="carwash">🧼 Carwash</option>
          </select>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "12px 18px", display: "flex", flexDirection: "column", gap: "8px" }}>
          {visibles.length === 0 ? (
            <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "30px 10px", fontSize: "0.9rem" }}>
              {lista.length === 0 ? "No hay órdenes abiertas en Taller ni en Carwash." : "Ninguna orden coincide con la búsqueda."}
            </div>
          ) : visibles.map(o => (
            <button
              type="button"
              key={`${o.modulo}_${o.id}`}
              onClick={() => onSeleccionar && onSeleccionar(o)}
              style={{ textAlign: "left", display: "flex", alignItems: "center", gap: "12px", padding: "11px 13px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.03)", color: "#fff", cursor: "pointer" }}
            >
              <span style={{ fontSize: "1.4rem" }}>{o.modulo === "taller" ? "🔧" : "🧼"}</span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ display: "block", fontWeight: 800, fontSize: "0.92rem", wordBreak: "break-word" }}>{o.cliente}</span>
                <span style={{ display: "block", fontSize: "0.78rem", color: "#cbd5e1" }}>
                  <strong style={{ color: "#93c5fd" }}>{o.placa || "Sin placa"}</strong>{o.vehiculo ? ` · ${o.vehiculo}` : ""}
                </span>
                <span style={{ display: "block", fontSize: "0.72rem", color: "var(--text-muted)" }}>
                  {o.modulo === "taller" ? "Orden de Taller" : "Orden de Carwash"} · {o.estado}
                </span>
              </span>
              <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#34d399", whiteSpace: "nowrap" }}>Cargar →</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
  return createPortal(contenido, document.body);
}
