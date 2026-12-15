/**
 * Sinh ký tự đại diện ngắn cho ảnh đại diện mặc định từ họ tên hoặc email.
 * Ưu tiên ghép chữ cái đầu của từ đầu và từ cuối (vd. "Nguyễn Văn An" → "NA"),
 * fallback về 2 ký tự đầu nếu chỉ có 1 từ hoặc email.
 */
export function getUserInitials(
  fullName?: string | null,
  email?: string | null,
): string {
  const cleanedName = (fullName || "").trim();
  if (cleanedName) {
    const parts = cleanedName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = parts[0].charAt(0);
      const last = parts[parts.length - 1].charAt(0);
      return `${first}${last}`.toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }

  const cleanedEmail = (email || "").trim();
  if (cleanedEmail) {
    return cleanedEmail.slice(0, 2).toUpperCase();
  }

  return "U";
}
