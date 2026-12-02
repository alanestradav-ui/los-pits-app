import React, { useState } from "react";
import { createPortal } from "react-dom";
import { X, Plus, Printer, Receipt, Trash2 } from "lucide-react";
import { formatMoney, formatNumero } from "../utils/storage";
import { themeHtmlDocument } from "../utils/branding";

/* ================================================================
   💵 Anticipos y Recibos de Caja (versión reutilizable, usada en Carwash)
   Misma funcionalidad que la del Taller: registrar anticipos, ver el
   historial, imprimir el recibo de caja y anular (solo encargados).
   ================================================================ */

export const listaAnticipos = (o) => {
  if (!o) return [];
  if (Array.isArray(o.anticipos) && o.anticipos.length > 0) return o.anticipos;
  if (parseFloat(o.anticipo) > 0) {
    return [{
      id: "ANT-INICIAL",
      monto: parseFloat(o.anticipo),
      metodoPago: o.metodoPago || "Efectivo",
      referencia: "Anticipo de apertura",
      notas: "Registrado al crear la orden",
      fecha: o.fecha || new Date().toISOString(),
      registradoPor: o.creadoPor || "Admin"
    }];
  }
  return [];
};

export const totalAnticipos = (o) => listaAnticipos(o).reduce((s, a) => s + (parseFloat(a.monto) || 0), 0);

const datosVehiculo = (o) => {
  const v = o && typeof o.vehiculo === "object" && o.vehiculo ? o.vehiculo : {};
  return {
    placa: o.placa || v.placa || "",
    marca: o.marca || v.marca || "",
    linea: o.linea || v.linea || "",
    color: o.color || v.color || "",
    anio: o.anio || v.anio || "",
    kilometraje: o.kilometraje || v.kilometraje || "",
    chasis: o.chasis || v.chasis || ""
  };
};

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const imprimirReciboAnticipo = ({ orden, anticipo, totalOrden, workshopBranding, tipoOrden = "Carwash", servicio = "" }) => {
  if (!orden || !anticipo) return;
  const win = window.open("", "_blank");
  if (!win) {
    alert("Por favor permite las ventanas emergentes (popups) para imprimir el recibo de caja.");
    return;
  }
  const total = parseFloat(totalOrden) || 0;
  const acumulado = totalAnticipos(orden);
  const saldo = total > 0 ? Math.max(0, total - acumulado) : 0;
  const fecha = (anticipo.fecha ? new Date(anticipo.fecha) : new Date())
    .toLocaleDateString("es-GT", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const correlativo = String(anticipo.id || "").replace("ANT-", "");
  const v = datosVehiculo(orden);

  win.document.write(themeHtmlDocument(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Recibo de Caja - Anticipo #${esc(correlativo)} - ${esc(orden.cliente)}</title>
        <style>
          @page { size: auto; margin: 12mm; }
          * { box-sizing: border-box; }
          body { font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif; color: #1f2937; margin: 0; padding: 15px; background: #fff; line-height: 1.4; }
          .receipt-box { max-width: 680px; margin: 0 auto; border: 2px solid #1e3a8a; border-radius: 12px; padding: 22px; }
          .header-flex { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 14px; }
          .company-name { font-size: 22px; font-weight: 900; color: #1e3a8a; margin: 0; letter-spacing: -0.5px; }
          .company-sub { font-size: 11px; font-weight: 700; color: #4b5563; text-transform: uppercase; margin: 3px 0 0 0; }
          .badge-correlativo { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 6px 12px; text-align: right; }
          .badge-title { font-size: 11px; font-weight: 800; color: #1e40af; text-transform: uppercase; margin: 0; }
          .badge-num { font-size: 16px; font-weight: 900; color: #0f172a; margin: 2px 0 0 0; }
          .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
          .card-section { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
          .sec-title { font-size: 11px; font-weight: 800; text-transform: uppercase; color: #1e3a8a; margin: 0 0 6px 0; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
          .row-data { display: flex; justify-content: space-between; gap: 10px; font-size: 12px; margin-bottom: 4px; }
          .lbl { color: #64748b; font-weight: 600; }
          .val { color: #0f172a; font-weight: 700; text-align: right; }
          .banner-monto { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); color: #fff; border-radius: 10px; padding: 14px 18px; margin: 14px 0; display: flex; justify-content: space-between; align-items: center; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .banner-lbl { font-size: 13px; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px; }
          .banner-val { font-size: 24px; font-weight: 900; }
          .table-balance { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
          .table-balance th, .table-balance td { border: 1px solid #cbd5e1; padding: 6px 10px; }
          .table-balance th { background: #f1f5f9; color: #334155; text-align: left; }
          .table-balance td.num { text-align: right; font-weight: 800; }
          .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 45px; text-align: center; }
          .sig-line { border-top: 1px solid #475569; padding-top: 6px; font-size: 11px; color: #334155; font-weight: 700; text-transform: uppercase; }
          .footer-notes { margin-top: 18px; padding-top: 8px; border-top: 1px dashed #cbd5e1; font-size: 10px; color: #64748b; text-align: center; }
          @media print { body { padding: 0; } .receipt-box { border: 1.5px solid #000; } }
        </style>
      </head>
      <body>
        <div class="receipt-box">
          <div class="header-flex">
            <div>
              <h1 class="company-name">🏁 LOS PITS AUTO CENTER</h1>
              <p class="company-sub">Taller Mecánico Especializado &amp; Carwash</p>
              <p style="font-size: 11px; color: #64748b; margin: 2px 0 0 0;">Comprobante Oficial de Caja - Anticipo a Cuenta</p>
            </div>
            <div class="badge-correlativo">
              <p class="badge-title">Recibo de Caja</p>
              <p class="badge-num">#REC-${esc(correlativo.slice(-6) || "0001")}</p>
              <small style="color: #64748b; font-size: 10px;">Orden ${esc(tipoOrden)} #${esc(String(orden.id).slice(-10))}</small>
            </div>
          </div>

          <div class="grid-2">
            <div class="card-section">
              <div class="sec-title">👤 Datos del Cliente</div>
              <div class="row-data"><span class="lbl">Cliente:</span><span class="val">${esc(orden.cliente)}</span></div>
              <div class="row-data"><span class="lbl">Teléfono:</span><span class="val">${esc(orden.telefono || "N/A")}</span></div>
              <div class="row-data"><span class="lbl">NIT:</span><span class="val">${esc(orden.nit || "C/F")}</span></div>
              <div class="row-data"><span class="lbl">Facturación:</span><span class="val">${esc(orden.nombreFacturacion || orden.cliente)}</span></div>
            </div>
            <div class="card-section">
              <div class="sec-title">🚗 Datos del Vehículo</div>
              <div class="row-data"><span class="lbl">Placa:</span><span class="val" style="color: #1e40af;">${esc(v.placa || "N/A")}</span></div>
              <div class="row-data"><span class="lbl">Vehículo:</span><span class="val">${esc([v.marca, v.linea].filter(Boolean).join(" ") || "N/A")}</span></div>
              <div class="row-data"><span class="lbl">Color / Año:</span><span class="val">${esc([v.color, v.anio].filter(Boolean).join(" • ") || "N/A")}</span></div>
              <div class="row-data"><span class="lbl">Kilometraje:</span><span class="val">${v.kilometraje ? esc((parseInt(v.kilometraje) || 0).toLocaleString()) + " Km" : "N/A"}</span></div>
              ${v.chasis ? `<div class="row-data"><span class="lbl">Chasis:</span><span class="val">${esc(v.chasis)}</span></div>` : ""}
            </div>
          </div>

          <div class="banner-monto">
            <div>
              <div class="banner-lbl">Monto Aportado (Anticipo)</div>
              <div style="font-size: 12px; opacity: 0.9; margin-top: 2px;">Método de Pago: <strong>${esc((anticipo.metodoPago || "Efectivo").toUpperCase())}</strong></div>
            </div>
            <div class="banner-val">Q${formatNumero(parseFloat(anticipo.monto))}</div>
          </div>

          <div class="card-section" style="margin-bottom: 14px;">
            <div class="sec-title">📋 Información de la Transacción</div>
            <div class="row-data"><span class="lbl">Fecha y Hora de Recepción:</span><span class="val">${esc(fecha)}</span></div>
            <div class="row-data"><span class="lbl">No. Referencia / Autorización / Boleta:</span><span class="val">${esc(anticipo.referencia || "No especificada")}</span></div>
            <div class="row-data"><span class="lbl">Concepto / Motivo:</span><span class="val">${esc(anticipo.notas || `Anticipo a cuenta de servicio de ${tipoOrden.toLowerCase()}`)}</span></div>
            <div class="row-data"><span class="lbl">Servicio:</span><span class="val">${esc(servicio || "Servicio General")}</span></div>
            <div class="row-data"><span class="lbl">Recibido en Caja Por:</span><span class="val">${esc(anticipo.registradoPor || "Caja Los Pits")}</span></div>
          </div>

          <div class="card-section">
            <div class="sec-title">💰 Estado de Cuenta de la Orden de ${esc(tipoOrden)}</div>
            <table class="table-balance">
              <thead><tr><th>Concepto Contable</th><th style="text-align: right;">Monto</th></tr></thead>
              <tbody>
                <tr><td>Total del Servicio</td><td class="num">${total > 0 ? "Q" + formatNumero(total) : "Pendiente"}</td></tr>
                <tr><td>Total Anticipos Acumulados a la Fecha</td><td class="num" style="color: #16a34a;">- Q${formatNumero(acumulado)}</td></tr>
                <tr style="background: #f8fafc; font-weight: 800;">
                  <td>Saldo Pendiente por Liquidar</td>
                  <td class="num" style="color: ${saldo > 0 ? "#dc2626" : "#16a34a"}; font-size: 13px;">${total > 0 ? "Q" + formatNumero(saldo) : "Por definir"}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="signatures">
            <div><div class="sig-line">Firma del Cliente<br/><small style="font-weight: normal; color: #64748b;">${esc(orden.cliente)}</small></div></div>
            <div><div class="sig-line">Recibido en Caja (Sello y Firma)<br/><small style="font-weight: normal; color: #64748b;">${esc(anticipo.registradoPor || "Caja Los Pits")}</small></div></div>
          </div>

          <div class="footer-notes">
            Este comprobante ampara legalmente el anticipo indicado. El valor aportado será deducido íntegramente de la liquidación final al momento de la entrega del vehículo. Conserve este comprobante.
          </div>
        </div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
    </html>
  `, workshopBranding));
  win.document.close();
};

const ahoraLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export default function AnticiposModal({
  orden,
  totalOrden = 0,
  tipoOrden = "Carwash",
  servicio = "",
  usuarioActual,
  puedeEliminar = false,
  workshopBranding,
  onGuardar,
  onClose
}) {
  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState("Efectivo");
  const [referencia, setReferencia] = useState("");
  const [notas, setNotas] = useState("");
  const [fecha, setFecha] = useState(ahoraLocal());

  if (!orden) return null;
  const lista = listaAnticipos(orden);
  const acumulado = totalAnticipos(orden);
  const total = parseFloat(totalOrden) || 0;
  const saldo = Math.max(0, total - acumulado);
  const v = datosVehiculo(orden);

  const guardarOrden = (anticipos) => {
    const actualizada = {
      ...orden,
      anticipos,
      anticipo: anticipos.reduce((s, a) => s + (parseFloat(a.monto) || 0), 0),
      updatedAt: new Date().toISOString()
    };
    onGuardar && onGuardar(actualizada);
    return actualizada;
  };

  const registrar = (imprimir) => {
    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) {
      alert("Por favor ingresa un monto válido mayor a 0 para el anticipo.");
      return;
    }
    if (total > 0 && montoNum > saldo + 0.009) {
      if (!window.confirm(`El anticipo (${formatMoney(montoNum)}) es mayor que el saldo pendiente (${formatMoney(saldo)}). ¿Deseas registrarlo de todas formas?`)) return;
    }
    const nuevo = {
      id: "ANT-" + Date.now(),
      monto: montoNum,
      metodoPago: metodo,
      referencia: referencia.trim(),
      notas: notas.trim(),
      fecha: fecha ? new Date(fecha).toISOString() : new Date().toISOString(),
      registradoPor: usuarioActual?.nombre || usuarioActual?.nombreCompleto || usuarioActual?.user || "Admin"
    };
    const actualizada = guardarOrden([...lista, nuevo]);
    setMonto(""); setReferencia(""); setNotas(""); setFecha(ahoraLocal());
    if (imprimir) {
      imprimirReciboAnticipo({ orden: actualizada, anticipo: nuevo, totalOrden: total, workshopBranding, tipoOrden, servicio });
    } else {
      alert(`✅ Anticipo por ${formatMoney(montoNum)} registrado con éxito.`);
    }
  };

  const eliminar = (id) => {
    if (!puedeEliminar) {
      alert("Solo el personal administrativo o cajero puede anular un anticipo.");
      return;
    }
    if (!window.confirm("¿Seguro que deseas eliminar este anticipo? Esta acción revertirá el saldo de la orden.")) return;
    guardarOrden(lista.filter(a => String(a.id) !== String(id)));
  };

  const lbl = { display: "block", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-muted)", marginBottom: "6px" };
  const tarjeta = { backgroundColor: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "12px", padding: "16px" };

  const contenido = (
    <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.75)", backdropFilter: "blur(5px)", zIndex: 1100, display: "flex", alignItems: "center", justifyContent: "center", padding: "12px" }}>
      <div className="glass-panel" style={{ width: "96%", maxWidth: "820px", maxHeight: "calc(var(--alto-app, 100vh) - 24px)", display: "flex", flexDirection: "column", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px", overflow: "hidden", textAlign: "left", boxSizing: "border-box" }}>
        {/* Encabezado */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", padding: "16px 20px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800, color: "var(--color-primary)" }}>💵 Anticipos y Recibos de Caja</h3>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "4px", wordBreak: "break-word" }}>
              {tipoOrden} • {[v.marca, v.linea].filter(Boolean).join(" ")} ({v.placa || "S/P"}) — Cliente: {orden.cliente || "Cliente"}{servicio ? ` — ${servicio}` : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost" style={{ padding: "6px 10px" }} title="Cerrar"><X size={20} /></button>
        </div>

        {/* Resumen */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "12px", padding: "12px 20px", backgroundColor: "rgba(15,23,42,0.6)", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ backgroundColor: "rgba(255,255,255,0.03)", padding: "10px 14px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.06)" }}>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>Total del Servicio</div>
            <div style={{ fontSize: "1.2rem", fontWeight: 800, color: "#fff", marginTop: "2px" }}>{formatMoney(total)}</div>
          </div>
          <div style={{ backgroundColor: "rgba(16,185,129,0.08)", padding: "10px 14px", borderRadius: "8px", border: "1px solid rgba(16,185,129,0.25)" }}>
            <div style={{ fontSize: "0.75rem", color: "var(--color-success)", textTransform: "uppercase", fontWeight: 700 }}>Anticipos Abonados</div>
            <div style={{ fontSize: "1.2rem", fontWeight: 800, color: "var(--color-success)", marginTop: "2px" }}>{formatMoney(acumulado)}</div>
          </div>
          <div style={{ backgroundColor: saldo > 0 ? "rgba(245,158,11,0.08)" : "rgba(59,130,246,0.08)", padding: "10px 14px", borderRadius: "8px", border: `1px solid ${saldo > 0 ? "rgba(245,158,11,0.3)" : "rgba(59,130,246,0.25)"}` }}>
            <div style={{ fontSize: "0.75rem", color: saldo > 0 ? "var(--color-warning)" : "var(--color-primary)", textTransform: "uppercase", fontWeight: 700 }}>Saldo Restante</div>
            <div style={{ fontSize: "1.2rem", fontWeight: 800, color: saldo > 0 ? "var(--color-warning)" : "var(--color-primary)", marginTop: "2px" }}>{formatMoney(saldo)}</div>
          </div>
        </div>

        {/* Cuerpo */}
        <div style={{ flex: 1, overflowY: "auto", padding: "20px", display: "flex", flexDirection: "column", gap: "20px" }}>
          <div style={tarjeta}>
            <h4 style={{ margin: "0 0 14px 0", fontSize: "0.95rem", color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
              <Plus size={16} color="var(--color-primary)" /> Registrar Nuevo Anticipo
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "12px" }}>
              <div>
                <label style={lbl}>Monto del Anticipo (Q) *</label>
                <input type="number" step="any" min="0.01" className="input-field" placeholder="Ej. 100.00" value={monto} onChange={(e) => setMonto(e.target.value)} style={{ width: "100%", fontSize: "1rem", fontWeight: "bold" }} />
              </div>
              <div>
                <label style={lbl}>Método de Pago *</label>
                <select className="input-field" value={metodo} onChange={(e) => setMetodo(e.target.value)} style={{ width: "100%" }}>
                  <option value="Efectivo">💵 Efectivo</option>
                  <option value="Transferencia">📲 Transferencia Bancaria</option>
                  <option value="Tarjeta">💳 Tarjeta de Débito / Crédito</option>
                  <option value="Cheque">📑 Cheque</option>
                  <option value="Depósito">🏦 Depósito Bancario</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>
              <div>
                <label style={lbl}>Fecha y Hora</label>
                <input type="datetime-local" className="input-field" value={fecha} onChange={(e) => setFecha(e.target.value)} style={{ width: "100%" }} />
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px", marginTop: "12px" }}>
              <div>
                <label style={lbl}>No. Referencia / Boleta / Voucher</label>
                <input type="text" className="input-field" placeholder="Ej. Trx #123456 / Boleta 789" value={referencia} onChange={(e) => setReferencia(e.target.value)} style={{ width: "100%" }} />
              </div>
              <div>
                <label style={lbl}>Concepto / Notas</label>
                <input type="text" className="input-field" placeholder="Ej. Anticipo para lavado de motor..." value={notas} onChange={(e) => setNotas(e.target.value)} style={{ width: "100%" }} />
              </div>
            </div>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "16px", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-secondary" onClick={() => registrar(false)}>💾 Guardar Anticipo</button>
              <button type="button" className="btn btn-primary" onClick={() => registrar(true)} style={{ display: "flex", alignItems: "center", gap: "6px", backgroundColor: "var(--color-success)", borderColor: "var(--color-success)", fontWeight: "bold" }}>
                <Printer size={16} /> Registrar e Imprimir Recibo
              </button>
            </div>
          </div>

          <div style={tarjeta}>
            <h4 style={{ margin: "0 0 14px 0", fontSize: "0.95rem", color: "#fff", display: "flex", alignItems: "center", gap: "8px" }}>
              <Receipt size={16} color="var(--color-success)" /> Historial de Anticipos Recibidos ({lista.length})
            </h4>
            {lista.length === 0 ? (
              <div style={{ textAlign: "center", padding: "24px 10px", color: "var(--text-muted)", fontSize: "0.88rem" }}>No hay anticipos registrados para esta orden aún.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {lista.map((ant, idx) => (
                  <div key={ant.id || idx} style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.05)" }}>
                    <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                      <div style={{ fontWeight: 800, color: "var(--color-success)" }}>
                        {formatMoney(ant.monto || 0)} <span style={{ marginLeft: "6px", padding: "2px 8px", borderRadius: "4px", backgroundColor: "rgba(59,130,246,0.15)", border: "1px solid rgba(59,130,246,0.3)", color: "var(--color-primary)", fontSize: "0.74rem", fontWeight: 600 }}>{ant.metodoPago || "Efectivo"}</span>
                      </div>
                      <div style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginTop: "2px" }}>
                        {ant.fecha ? new Date(ant.fecha).toLocaleDateString("es-GT", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "N/D"} · {ant.registradoPor || "Admin"}
                      </div>
                      {ant.referencia && <div style={{ fontSize: "0.78rem", color: "#e2e8f0" }}>Ref: {ant.referencia}</div>}
                      {ant.notas && <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{ant.notas}</div>}
                    </div>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <button type="button" className="btn btn-ghost" title="Imprimir Recibo de Caja"
                        onClick={() => imprimirReciboAnticipo({ orden, anticipo: ant, totalOrden: total, workshopBranding, tipoOrden, servicio })}
                        style={{ padding: "4px 8px", fontSize: "0.78rem", color: "var(--color-primary)", border: "1px solid rgba(59,130,246,0.3)", display: "flex", alignItems: "center", gap: "4px" }}>
                        <Printer size={13} /> Recibo
                      </button>
                      {puedeEliminar && (
                        <button type="button" className="btn btn-ghost" title="Eliminar Anticipo" onClick={() => eliminar(ant.id)}
                          style={{ padding: "4px 8px", fontSize: "0.78rem", color: "var(--color-danger)", border: "1px solid rgba(239,68,68,0.3)" }}>
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", padding: "14px 20px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </div>
  );

  return createPortal(contenido, document.body);
}
