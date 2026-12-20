
import { pool } from '../src/config/database.js';
import bcrypt from 'bcrypt';

async function createUser() {
  const email = 'Ramos@12';
  const password = 'Carlos123456789';
  const companyId = 'f50af455-c87d-4927-884d-1b020ea37edb';
  const companyName = 'Tienda de polos';

  console.log(`🚀 Iniciando creación de usuario para ${email}...`);

  try {
    // 1. Verificar/Crear Empresa
    const companyRes = await pool.query('SELECT * FROM companies WHERE id = $1', [companyId]);
    if (companyRes.rowCount === 0) {
      console.log(`🏢 La empresa ${companyId} no existe en SQL. Creándola...`);
      await pool.query(
        'INSERT INTO companies (id, name, status) VALUES ($1, $2, $3)',
        [companyId, companyName, 'active']
      );
      console.log('✅ Empresa creada.');
    } else {
      console.log('✅ Empresa ya existe en SQL.');
    }

    // 2. Hash de contraseña
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // 3. Crear Usuario
    // Primero verificamos si ya existe por email
    const userExistsRes = await pool.query('SELECT * FROM system_users WHERE email = $1', [email]);
    if (userExistsRes.rowCount > 0) {
      console.log(`⚠️ El usuario ${email} ya existe. Actualizando contraseña...`);
      await pool.query(
        'UPDATE system_users SET password_hash = $1, company_id = $2, role = $3 WHERE email = $4',
        [passwordHash, companyId, 'owner', email]
      );
    } else {
      console.log(`👤 Creando nuevo usuario ${email}...`);
      await pool.query(
        'INSERT INTO system_users (company_id, email, password_hash, name, role) VALUES ($1, $2, $3, $4, $5)',
        [companyId, email, passwordHash, 'Ramos', 'owner']
      );
    }

    console.log('🎉 ¡Usuario creado exitosamente en NEON!');
    console.log('Ahora deberías poder iniciar sesión en el CRM.');

  } catch (error) {
    console.error('❌ Error al crear el usuario:', error);
  } finally {
    await pool.end();
  }
}

createUser();
