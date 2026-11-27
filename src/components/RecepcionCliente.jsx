import React, { useEffect, useMemo, useRef, useState } from "react";
import { findVehiclesForClient } from "../utils/vehicleHelpers";

/* ================================================================
   👤 Recepción: primero los datos del cliente (teléfono y nombre).
   - Verifica si el cliente ya está registrado.
   - Si lo está, muestra sus vehículos para seleccionar y un botón
     para agregar un vehículo nuevo.
   No guarda nada por sí mismo: solo llama a las funciones del formulario.
   ================================================================ */

const soloDigitos = (s) => String(s || "").replace(/\D/g, "");
const normTxt = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

export default function RecepcionCliente({
  telefono = "",
  cliente = "",
  onTelefonoChange,
  onClienteChange,
  onSeleccionarCliente,
  onSeleccionarVehiculo,
  onNuevoVehiculo,
  placaActual = "",
  clientes = [],
  vehiculos = [],
  ordenes = [],
  carwash = [],
  opcional = false,
  requerido = false,
  inputStyle = {},
  labelStyle = {}
}) {
  const [seleccionado, setSeleccionado] = useState(null); // cliente elegido de la lista
  const [mostrarLista, setMostrarLista] = useState(false);
  const [modoNuevoVehiculo, setModoNuevoVehiculo] = useState(false);
  const autollenadoRef = useRef("");

  const telDig = soloDigitos(telefono);
  const lista = Array.isArray(clientes) ? clientes.filter(Boolean) : [];

  // Cliente registrado: coincidencia exacta de teléfono (≥ 8 dígitos) o el elegido de la lista
  const registrado = useMemo(() => {
    if (telDig.length >= 8) {
      const exacto = lista.find(c => soloDigitos(c.telefono) === telDig);
      if (exacto) return exacto;
    }
    if (seleccionado) {
      const mismoTel = soloDigitos(seleccionado.telefono) === telDig;
      const mismoNombre = normTxt(seleccionado.nombre) === normTxt(cliente);
      if ((telDig && mismoTel) || (!telDig && mismoNombre) || (mismoTel && mismoNombre)) return seleccionado;
    }
    return null;
  }, [telDig, cliente, seleccionado, clientes]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al reconocer el teléfono de un cliente registrado, llenar su nombre (si aún está vacío)
  useEffect(() => {
    if (!registrado) { autollenadoRef.current = ""; return; }
    const clave = soloDigitos(registrado.telefono) || normTxt(registrado.nombre);
    if (autollenadoRef.current === clave) return;
    autollenadoRef.current = clave;
    if (!String(cliente || "").trim() && typeof onSeleccionarCliente === "function") {
      onSeleccionarCliente(registrado);
    }
  }, [registrado]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sugerencias mientras se escribe teléfono o nombre
  const sugerencias = useMemo(() => {
    if (registrado) return [];
    const nom = normTxt(cliente);
    if (telDig.length < 3 && nom.length < 2) return [];
    return lista.filter(c =>
      (telDig.length >= 3 && soloDigitos(c.telefono).includes(telDig)) ||
      (nom.length >= 2 && normTxt(c.nombre).includes(nom))
    ).slice(0, 6);
  }, [telDig, cliente, registrado, clientes]); // eslint-disable-line react-hooks/exhaustive-deps

  const vehiculosCliente = useMemo(() => {
    if (!registrado) return [];
    return findVehiclesForClient({
      clienteNombre: registrado.nombre,
      clienteTelefono: registrado.telefono,
      clienteId: registrado.id,
      vehiculos,
      ordenes,
      carwash
    });
  }, [registrado, vehiculos, ordenes, carwash]);

  const elegirCliente = (c) => {
    setSeleccionado(c);
    setMostrarLista(false);
    setModoNuevoVehiculo(false);
    autollenadoRef.current = soloDigitos(c.telefono) || normTxt(c.nombre);
    if (typeof onSeleccionarCliente === "function") onSeleccionarCliente(c);
  };

  const placaSel = String(placaActual || "").toUpperCase().replace(/\s+/g, "");
  const esMismaPlaca = (p) => {
    const a = String(p || "").toUpperCase().replace(/\s+/g, "");
    return a && placaSel && (a === placaSel || a.replace(/^[A-Z]+-/, "") === placaSel.replace(/^[A-Z]+-/, ""));
  };

  const lbl = { fontSize: "0.85rem", fontWeight: 600, color: "var(--text-muted)", ...labelStyle };
  const inp = { width: "100%", boxSizing: "border-box", ...inputStyle };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "12px", borderRadius: "12px", border: "1px solid rgba(59,130,246,0.35)", background: "rgba(59,130,246,0.06)", textAlign: "left" }}>
      <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#93c5fd" }}>
        👤 Datos del cliente {opcional ? <span style={{ fontWeight: 600, color: "var(--text-muted)" }}>(opcional)</span> : null}
      </div>

      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", position: "relative" }}>
        <div style={{ flex: "1 1 160px", minWidth: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
          <label style={lbl}>Teléfono{opcional ? "" : " *"}</label>
          <input
            type="tel"
            required={requerido}
            inputMode="tel"
            autoComplete="off"
            placeholder="Ej. 5544-3322"
            className="input-field"
            value={telefono}
            onChange={(e) => { onTelefonoChange && onTelefonoChange(e.target.value); setMostrarLista(true); }}
            onFocus={() => setMostrarLista(true)}
            onBlur={() => setTimeout(() => setMostrarLista(false), 200)}
            style={inp}
          />
        </div>
        <div style={{ flex: "1.4 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
          <label style={lbl}>Nombre del cliente{opcional ? "" : " *"}</label>
          <input
            required={requerido}
            autoComplete="off"
            placeholder="Nombre del cliente"
            className="input-field"
            value={cliente}
            onChange={(e) => { onClienteChange && onClienteChange(e.target.value); setMostrarLista(true); }}
            onFocus={() => setMostrarLista(true)}
            onBlur={() => setTimeout(() => setMostrarLista(false), 200)}
            style={inp}
          />
        </div>

        {mostrarLista && sugerencias.length > 0 && (
          <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 120, marginTop: "4px", background: "#181b22", border: "1px solid rgba(255,255,255,0.15)", borderRadius: "10px", boxShadow: "0 8px 18px rgba(0,0,0,0.55)", overflow: "hidden" }}>
            <div style={{ padding: "6px 12px", fontSize: "0.7rem", color: "var(--text-muted)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>Clientes registrados que coinciden:</div>
            {sugerencias.map((c, i) => (
              <div
                key={`${c.telefono || ""}_${i}`}
                onMouseDown={(e) => { e.preventDefault(); elegirCliente(c); }}
                className="suggestion-item"
                style={{ padding: "9px 12px", cursor: "pointer", fontSize: "0.85rem", color: "#fff", borderBottom: "1px solid rgba(255,255,255,0.04)" }}
              >
                <strong>{c.nombre || "Sin nombre"}</strong> <span style={{ color: "#9ca3af", fontSize: "0.78rem" }}>📞 {c.telefono || "sin teléfono"}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {registrado ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#34d399" }}>
            ✅ Cliente registrado: {registrado.nombre || "Sin nombre"}{registrado.nit && registrado.nit !== "C/F" ? ` · NIT ${registrado.nit}` : ""}
          </div>
          <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-muted)" }}>
            {vehiculosCliente.length > 0 ? `🚗 Selecciona el vehículo (${vehiculosCliente.length}):` : "Este cliente aún no tiene vehículos registrados."}
          </div>
          {vehiculosCliente.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 190px), 1fr))", gap: "8px" }}>
              {vehiculosCliente.map((v, i) => {
                const activo = !modoNuevoVehiculo && esMismaPlaca(v.placa);
                return (
                  <button
                    type="button"
                    key={`${v.placa}_${i}`}
                    onClick={() => { setModoNuevoVehiculo(false); onSeleccionarVehiculo && onSeleccionarVehiculo(v); }}
                    style={{
                      textAlign: "left", padding: "9px 11px", borderRadius: "10px", cursor: "pointer",
                      border: activo ? "2px solid #3b82f6" : "1px solid rgba(255,255,255,0.12)",
                      background: activo ? "rgba(59,130,246,0.2)" : "rgba(0,0,0,0.25)", color: "#fff"
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: "0.9rem" }}>{activo ? "✔ " : ""}{v.placa || "Sin placa"}</div>
                    <div style={{ fontSize: "0.75rem", color: "#cbd5e1" }}>{[v.marca, v.linea, v.anio || v.modelo, v.color].filter(Boolean).join(" · ") || "Sin datos"}</div>
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => { setModoNuevoVehiculo(true); onNuevoVehiculo && onNuevoVehiculo(); }}
            style={{ alignSelf: "flex-start", padding: "7px 14px", fontSize: "0.8rem", color: "#34d399", borderColor: "rgba(16,185,129,0.45)" }}
          >
            ➕ Agregar vehículo nuevo
          </button>
          {modoNuevoVehiculo && (
            <div style={{ fontSize: "0.76rem", color: "#fbbf24" }}>Ingresa los datos del vehículo nuevo en los campos de abajo.</div>
          )}
        </div>
      ) : (
        telDig.length >= 8 && (
          <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#fbbf24" }}>
            🆕 Cliente nuevo: se registrará al guardar. Completa los datos del vehículo abajo.
          </div>
        )
      )}
    </div>
  );
}
