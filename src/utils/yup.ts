import * as yup from 'yup';

export function safeValidateSync<T>(
  schema: yup.Schema<T>,
  data: unknown
): { success: true; data: T } | { success: false; errors: string[] } {
  try {
    const validData = schema.validateSync(data, { abortEarly: false });
    return { success: true, data: validData as T };
  } catch (err: any) {
    return { success: false, errors: err.errors || [err.message] };
  }
}

export default yup;
