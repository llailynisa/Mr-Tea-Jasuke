import 'dotenv/config';
import bcrypt from 'bcryptjs';
import prisma from '../src/config/prisma.js';

if (process.env.ALLOW_PRODUCTION_USER_BOOTSTRAP !== '1') {
  console.error('Set ALLOW_PRODUCTION_USER_BOOTSTRAP=1 untuk menjalankan script bootstrap.');
  process.exit(1);
}

const name = process.env.BOOTSTRAP_USER_NAME;
const username = process.env.BOOTSTRAP_USER_USERNAME;
const password = process.env.BOOTSTRAP_USER_PASSWORD;
const role = process.env.BOOTSTRAP_USER_ROLE || 'OWNER';

if (!name || !username || !password) {
  console.error('Wajib mengisi BOOTSTRAP_USER_NAME, BOOTSTRAP_USER_USERNAME, dan BOOTSTRAP_USER_PASSWORD.');
  process.exit(1);
}

if (!/^[a-zA-Z0-9]{3,50}$/.test(username)) {
  console.error('Username harus 3-50 karakter alfanumerik.');
  process.exit(1);
}

if (password.length < 12) {
  console.error('Password harus minimal 12 karakter.');
  process.exit(1);
}

if (!['OWNER', 'EMPLOYEE'].includes(role)) {
  console.error('BOOTSTRAP_USER_ROLE harus OWNER atau EMPLOYEE.');
  process.exit(1);
}

const passwordHash = await bcrypt.hash(password, 12);

const user = await prisma.user.upsert({
  where: { username },
  update: { name, passwordHash, role, isActive: true },
  create: { name, username, passwordHash, role, isActive: true },
});

console.log(`Akun berhasil dibuat/diperbarui: ${user.username} (${user.role})`);
await prisma.$disconnect();
