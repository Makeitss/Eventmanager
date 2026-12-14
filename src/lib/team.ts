import { z } from 'zod';

export const ROLES = { advisor: 'Asesor', supervisor: 'Supervisor', admin: 'Administrador' } as const;

const member = {
  name: z.string().trim().min(2, 'Escribe el nombre').max(100),
  role: z.enum(['advisor', 'supervisor', 'admin']),
  lineIds: z.array(z.string().uuid()).max(50),
};
export const memberInput = z.object({
  ...member,
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._-]{2,29}$/, 'El usuario debe tener entre 3 y 30 letras o números, sin espacios ni tildes'),
});
export const memberUpdate = z.object({ ...member, userId: z.string().uuid(), active: z.boolean() });
export type MemberInput = z.infer<typeof memberInput>;
export type MemberUpdate = z.infer<typeof memberUpdate>;

export interface TeamMember {
  id: string;
  name: string;
  username: string;
  role: MemberInput['role'];
  lineIds: string[];
  active: boolean;
  mustChangePassword: boolean;
  lastSignInAt: string | null;
  self: boolean;
}
export interface TeamData {
  lines: { id: string; name: string }[];
  members: TeamMember[];
}

export const lineInput = z.object({
  name: z.string().trim().min(2, 'Escribe el nombre de la línea').max(80),
  phone: z.string().trim().regex(/^\d{10,15}$/, 'Escribe el número con indicativo, solo dígitos'),
  advisorId: z.string().uuid().nullable(),
});
export type LineInput = z.infer<typeof lineInput>;
