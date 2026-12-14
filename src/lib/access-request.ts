import { z } from 'zod';

export const accessRequest = z.object({
  full_name: z.string().trim().min(2, 'Escribe tu nombre').max(100),
  business: z.string().trim().min(2, 'Escribe el nombre de tu negocio').max(120),
  whatsapp: z.string().trim().regex(/^\+?[0-9 ]{7,20}$/, 'Escribe un número válido, por ejemplo +57 300 123 4567'),
  email: z.string().trim().toLowerCase().email('Escribe un correo válido').max(255),
  /** Trampa: campo oculto que una persona nunca llena. */
  website: z.string().max(500).default(''),
});
