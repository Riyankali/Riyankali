// ============================================================================
// GULLY TURF GKL - Emoji constants
// Built from code points at runtime because the bundler mangles non-BMP
// characters (surrogate pairs) inside string literals. ASCII-only source keeps
// every message byte-exact.
// ============================================================================

export const E = {
  cricket: String.fromCodePoint(0x1f3cf), // 🏏
  party: String.fromCodePoint(0x1f389), // 🎉
  wave: String.fromCodePoint(0x1f44b), // 👋
  clipboard: String.fromCodePoint(0x1f4cb), // 📋
  calendar: String.fromCodePoint(0x1f4c5), // 📅
  alarm: String.fromCodePoint(0x23f0), // ⏰
  hourglass: String.fromCodePoint(0x231b), // ⌛
  money: String.fromCodePoint(0x1f4b0), // 💰
  card: String.fromCodePoint(0x1f4b3), // 💳
  pin: String.fromCodePoint(0x1f4cd), // 📍
  check: String.fromCodePoint(0x2705), // ✅
  cross: String.fromCodePoint(0x274c), // ❌
  warning: String.fromCodePoint(0x26a0, 0xfe0f), // ⚠️
  prohibited: String.fromCodePoint(0x1f6ab), // 🚫
  info: String.fromCodePoint(0x2139, 0xfe0f), // ℹ️
  noEntry: String.fromCodePoint(0x26d4), // ⛔
  mail: String.fromCodePoint(0x1f4e9), // 📩
  memo: String.fromCodePoint(0x1f4dd), // 📝
  tada: String.fromCodePoint(0x1f38a), // 🌻
  phone: String.fromCodePoint(0x1f4de), // 📞
  sparkles: String.fromCodePoint(0x2728), // ✨
  sun: String.fromCodePoint(0x2600, 0xfe0f), // ☀️
};
