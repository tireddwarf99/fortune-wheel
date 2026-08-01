import { BG, SURFACE, BORDER, GOLD, PURPLE, PINK, TEXT, MUTED } from "./theme"

export const panelStyle = {
  background:   SURFACE,
  border:       `1px solid ${BORDER}`,
  borderRadius: 16,
  padding:      "24px",
  minWidth:     260,
  flex:         "1 1 260px",
}

export const inputStyle = {
  flex:         1,
  background:   BG,
  border:       `1px solid ${BORDER}`,
  borderRadius: 10,
  padding:      "10px 14px",
  color:        TEXT,
  fontSize:     14,
  outline:      "none",
}

export const addBtnStyle = {
  background:   `linear-gradient(135deg, ${PURPLE}, ${PINK})`,
  border:       "none",
  borderRadius: 10,
  color:        "#fff",
  fontWeight:   700,
  fontSize:     20,
  padding:      "0 18px",
  cursor:       "pointer",
}

export const removeBtn = {
  background:   "transparent",
  border:       "none",
  color:        MUTED,
  cursor:       "pointer",
  fontSize:     14,
  padding:      "2px 6px",
  borderRadius: 6,
}

export const winnerBox = {
  background:     SURFACE,
  border:         `2px solid ${GOLD}`,
  borderRadius:   16,
  padding:        "20px 28px",
  textAlign:      "center",
  minWidth:       220,
  display:        "flex",
  flexDirection:  "column",
  alignItems:     "center",
  gap:            4,
}

export const deleteBtnStyle = {
  marginTop:    12,
  background:   "transparent",
  border:       `1px solid ${PINK}`,
  borderRadius: 8,
  color:        PINK,
  padding:      "6px 16px",
  cursor:       "pointer",
  fontSize:     13,
}

// Стиль для ползунка (range input) — применяется через className + глобальный CSS
export const sliderContainerStyle = {
  display:       "flex",
  flexDirection: "column",
  alignItems:    "center",
  gap:           4,
  width:         "100%",
  maxWidth:      200,
}

export const sliderLabelStyle = {
  display:        "flex",
  justifyContent: "space-between",
  width:          "100%",
  alignItems:     "center",
}

export const resetBtnStyle = {
  background:   `linear-gradient(135deg, ${PURPLE}, ${PINK})`,
  border:       "none",
  borderRadius: 10,
  color:        "#fff",
  fontWeight:   700,
  padding:      "8px 20px",
  fontSize:     14,
  cursor:       "pointer",
}

export const nextWheelBtnStyle = {
  background:    "transparent",
  border:        `2px solid ${GOLD}`,
  borderRadius:  14,
  color:         GOLD,
  fontWeight:    700,
  fontSize:      15,
  padding:       "10px 28px",
  cursor:        "pointer",
  letterSpacing: 0.5,
  transition:    "all .2s",
  width:         "100%",
  maxWidth:      240,
}

// Кнопка «Крутить» / «Вращается…» — фиксированный размер чтобы не прыгала
export function btnStyle(disabled) {
  return {
    background:    disabled ? BORDER : `linear-gradient(135deg, ${PURPLE}, ${PINK})`,
    border:        "none",
    borderRadius:  14,
    color:         disabled ? MUTED : "#fff",
    fontWeight:    800,
    fontSize:      18,
    // Фиксированная ширина и высота — текст меняется, размер нет
    width:         220,
    height:        54,
    cursor:        disabled ? "not-allowed" : "pointer",
    letterSpacing: 1,
    boxShadow:     disabled ? "none" : `0 4px 24px rgba(232,67,147,0.4)`,
    transition:    "background .2s, box-shadow .2s, color .2s",
    flexShrink:    0,
  }
}

export function itemRow(highlighted) {
  return {
    display:    "flex",
    alignItems: "center",
    background: highlighted ? `rgba(245,197,66,0.1)` : "transparent",
    border:     highlighted ? `1px solid rgba(245,197,66,0.4)` : `1px solid transparent`,
    borderRadius: 8,
    padding:    "6px 10px",
    transition: "all .2s",
  }
}
