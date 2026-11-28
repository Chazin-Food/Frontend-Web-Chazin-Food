import {
  getColombiaDateISO,
  extractDateOnlyISO,
  addDaysColombiaISO,
  MS_PER_DAY
} from "@/shared/utils/dateUtils";

export const MIN_CONTRATACION_ISO = "2015-01-01";
export const MAX_DIAS_ANTICIPACION_INICIO = 30;

export const normalizeTipoContrato = (val) =>
  String(val || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const CONTRACT_RULES = {
  "termino indefinido": {
    label: "Término Indefinido",
    fechaFinMode: "disabled",
    maxYears: null,
    badge: "(No aplica en Indefinido)",
    hint: "En contratos a Término Indefinido no aplica fecha de finalización."
  },
  "termino fijo": {
    label: "Término Fijo",
    fechaFinMode: "required",
    maxYears: 3,
    badge: "(Obligatorio · máx. 3 años)",
    requiredMessage: "La fecha de finalización es obligatoria para contratos a Término Fijo.",
    hint: "Contrato a Término Fijo: duración entre 1 día y máximo 3 años (Art. 46 CST)."
  },
  "aprendizaje sena": {
    label: "Aprendizaje SENA",
    fechaFinMode: "required",
    maxYears: 2,
    badge: "(Obligatorio · máx. 2 años)",
    requiredMessage: "La fecha de finalización es obligatoria para contratos de Aprendizaje SENA.",
    hint: "Aprendizaje SENA: fecha de cierre obligatoria y máximo 2 años (Ley 789 de 2002)."
  },
  "prestacion de servicios": {
    label: "Prestación de Servicios",
    fechaFinMode: "required",
    maxYears: 3,
    badge: "(Obligatorio · máx. 3 años)",
    requiredMessage: "La fecha de finalización es obligatoria para contratos de Prestación de Servicios.",
    hint: "Prestación de Servicios: requiere fecha límite de ejecución (máximo 3 años)."
  },
  "por obra o labor": {
    label: "Por Obra o Labor",
    fechaFinMode: "optional",
    maxYears: 3,
    badge: "(Opcional · máx. 3 años)",
    hint: "Por Obra o Labor: fecha estimada opcional (máximo 3 años si se especifica)."
  }
};

export function getContractRule(tipoContrato) {
  const norm = normalizeTipoContrato(tipoContrato || "Término Fijo");
  return (
    CONTRACT_RULES[norm] || {
      label: String(tipoContrato || "Término Fijo").trim() || "Término Fijo",
      fechaFinMode: "optional",
      maxYears: 3,
      badge: "(Opcional · máx. 3 años)",
      hint: "Duración máxima de 3 años desde la fecha de inicio."
    }
  );
}

export const isTerminoIndefinido = (tipo) => getContractRule(tipo).fechaFinMode === "disabled";
export const isTerminoFijo = (tipo) => normalizeTipoContrato(tipo) === "termino fijo";

export function addYearsColombiaISO(isoStr, years) {
  const clean = extractDateOnlyISO(isoStr);
  if (!clean || !Number.isFinite(Number(years))) return undefined;
  const [y, m, d] = clean.split("-").map(Number);
  const targetYear = y + Number(years);
  const daysInMonth = new Date(Date.UTC(targetYear, m, 0)).getUTCDate();
  const safeDay = Math.min(d, daysInMonth);
  return `${targetYear}-${String(m).padStart(2, "0")}-${String(safeDay).padStart(2, "0")}`;
}

export function getNextDayISO(isoStr) {
  const res = addDaysColombiaISO(isoStr, 1);
  return res || undefined;
}

export function getFechaInicioBounds({ isEditing = false, existingFechaInicio = null, todayISO = null } = {}) {
  const todayStr = todayISO || getColombiaDateISO();
  const defaultMax = addDaysColombiaISO(todayStr, MAX_DIAS_ANTICIPACION_INICIO);
  const existingISO = extractDateOnlyISO(existingFechaInicio);
  const max = isEditing && existingISO && existingISO > defaultMax ? existingISO : defaultMax;
  return {
    todayStr,
    min: MIN_CONTRATACION_ISO,
    max,
    defaultMax
  };
}

export function getFechaFinBounds({ tipoContrato, fechaInicio }) {
  const rule = getContractRule(tipoContrato);
  if (rule.fechaFinMode === "disabled") {
    return { disabled: true, required: false, min: undefined, max: undefined, rule };
  }
  const cleanInicio = extractDateOnlyISO(fechaInicio);
  return {
    disabled: false,
    required: rule.fechaFinMode === "required",
    min: cleanInicio ? getNextDayISO(cleanInicio) : MIN_CONTRATACION_ISO,
    max: cleanInicio && rule.maxYears ? addYearsColombiaISO(cleanInicio, rule.maxYears) : undefined,
    rule
  };
}

export function validateFechaInicioEmpleado(
  value,
  { isEditing = false, existingFechaInicio = null, todayISO = null } = {}
) {
  if (!value || !String(value).trim()) {
    return "La fecha de inicio de contratación es obligatoria.";
  }
  const clean = extractDateOnlyISO(value);
  if (!clean) {
    return "Ingresa una fecha de inicio válida.";
  }
  const { min, defaultMax } = getFechaInicioBounds({ isEditing, existingFechaInicio, todayISO });
  const existingISO = extractDateOnlyISO(existingFechaInicio);
  const isUnchangedExisting = Boolean(isEditing && existingISO && clean === existingISO);

  if (clean < min) {
    return `La fecha de inicio no puede ser anterior al ${min}.`;
  }
  if (!isUnchangedExisting && clean > defaultMax) {
    return `La fecha de inicio no puede superar ${MAX_DIAS_ANTICIPACION_INICIO} días a partir de hoy (máx. ${defaultMax}).`;
  }
  return "";
}

export function validateFechaFinEmpleado(value, { tipoContrato, fechaInicio }) {
  const { disabled, required, min, max, rule } = getFechaFinBounds({ tipoContrato, fechaInicio });
  if (disabled) return "";

  const cleanFin = value ? extractDateOnlyISO(value) : "";
  if (value && !cleanFin) {
    return "Ingresa una fecha de finalización válida.";
  }
  if (required && !cleanFin) {
    return rule.requiredMessage || `La fecha de finalización es obligatoria para contratos de ${rule.label}.`;
  }
  if (!cleanFin) return "";

  const cleanInicio = extractDateOnlyISO(fechaInicio);
  if (cleanInicio && cleanFin <= cleanInicio) {
    return "La fecha de finalización debe ser posterior a la fecha de inicio.";
  }
  if (max && cleanFin > max) {
    return `Para "${rule.label}", la fecha límite no puede superar ${rule.maxYears} años (máx. ${max}).`;
  }
  return "";
}

export { MS_PER_DAY };
