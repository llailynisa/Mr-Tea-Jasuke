import Joi from 'joi';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function dateOnly(fieldName) {
  return Joi.string()
    .pattern(DATE_ONLY_PATTERN)
    .custom((value, helpers) => {
      const parsedDate = new Date(`${value}T00:00:00.000Z`);
      if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== value) {
        return helpers.error('dateOnly.invalid');
      }
      return value;
    })
    .messages({
      'string.pattern.base': `${fieldName} harus berformat YYYY-MM-DD`,
      'dateOnly.invalid': `${fieldName} harus berupa tanggal kalender yang valid`,
    });
}
