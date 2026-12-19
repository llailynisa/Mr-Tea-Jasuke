import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';

export default async function bootstrapProductionUser() {
  if (process.env.ALLOW_PRODUCTION_USER_BOOTSTRAP !== '1') {
    return;
  }

  const name = process.env.BOOTSTRAP_USER_NAME;
  const username = process.env.BOOTSTRAP_USER_USERNAME;
  const password = process.env.BOOTSTRAP_USER_PASSWORD;
  const role = process.env.BOOTSTRAP_USER_ROLE || 'OWNER';

  if (!name || !username || !password) {
    throw new Error(
      'Bootstrap akun membutuhkan BOOTSTRAP_USER_NAME, BOOTSTRAP_USER_USERNAME, dan BOOTSTRAP_USER_PASSWORD.',
    );
  }

  if (!/^[a-zA-Z0-9]{3,50}$/.test(username)) {
    throw new Error('Username bootstrap harus 3-50 karakter alfanumerik.');
  }

  if (password.length < 12) {
    throw new Error('Password bootstrap harus minimal 12 karakter.');
  }

  if (!['OWNER', 'EMPLOYEE'].includes(role)) {
    throw new Error('BOOTSTRAP_USER_ROLE harus OWNER atau EMPLOYEE.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { username },
    update: { name, passwordHash, role, isActive: true },
    create: { name, username, passwordHash, role, isActive: true },
  });

  console.log(`[BOOTSTRAP] Akun berhasil dibuat/diperbarui: ${user.username} (${user.role})`);
}
