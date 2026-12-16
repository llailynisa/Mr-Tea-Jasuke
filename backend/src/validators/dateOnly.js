import Joi from 'joi';

/** Validasi string tanggal YYYY-MM-DD yang benar-benar ada di kalender. */
export function dateOnly(field) {
  return Joi.string()
    .trim()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .custom((value, helpers) => {
      const [tahun, bulan, tanggal] = value.split('-').map(Number);
      const date = new Date(Date.UTC(tahun, bulan - 1, tanggal));
      if (
        date.getUTCFullYear() !== tahun ||
        date.getUTCMonth() !== bulan - 1 ||
        date.getUTCDate() !== tanggal
      ) {
        return helpers.error('date.invalid');
      }
      return value;
    })
    .messages({
      'string.empty': `${field} tidak boleh kosong`,
      'string.pattern.base': `${field} harus berformat YYYY-MM-DD`,
      'date.invalid': `${field} bukan tanggal yang valid`,
      'any.required': `${field} wajib diisi`,
    });
}
