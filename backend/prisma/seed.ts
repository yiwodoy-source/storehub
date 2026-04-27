import { PrismaClient, Role, TransactionType } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding database...')

  // Feature flags
  const flags = ['csvExport', 'tooltips', 'reporting', 'barcode']
  for (const key of flags) {
    await prisma.featureFlag.upsert({
      where: { key },
      update: {},
      create: { key, enabled: ['csvExport', 'tooltips', 'reporting'].includes(key) },
    })
  }

  // Users
  const adminHash = await bcrypt.hash('admin123', 12)
  const empHash   = await bcrypt.hash('pass123', 12)

  const admin = await prisma.user.upsert({
    where: { empId: 'ADMIN01' },
    update: {},
    create: { empId: 'ADMIN01', name: 'Admin User',   department: 'Admin',       role: Role.admin,    passwordHash: adminHash },
  })
  const priya = await prisma.user.upsert({
    where: { empId: 'EMP101' },
    update: {},
    create: { empId: 'EMP101',  name: 'Priya Sharma', department: 'Engineering', role: Role.employee, passwordHash: empHash },
  })
  await prisma.user.upsert({
    where: { empId: 'EMP102' },
    update: {},
    create: { empId: 'EMP102',  name: 'Rahul Verma',  department: 'Marketing',   role: Role.employee, passwordHash: empHash },
  })

  // Items
  const itemsData = [
    { name: 'Blue Gel Pen',      category: 'Stationery',  unit: 'pcs',     stock: 120, minStock: 20 },
    { name: 'A4 Paper Ream',     category: 'Stationery',  unit: 'reams',   stock: 8,   minStock: 10 },
    { name: 'Sticky Notes',      category: 'Stationery',  unit: 'packs',   stock: 45,  minStock: 15 },
    { name: 'HDMI Cable 2m',     category: 'Electronics', unit: 'pcs',     stock: 6,   minStock: 5  },
    { name: 'USB-C Hub',         category: 'Electronics', unit: 'pcs',     stock: 3,   minStock: 5  },
    { name: 'Whiteboard Marker', category: 'Stationery',  unit: 'pcs',     stock: 0,   minStock: 10 },
    { name: 'Hand Sanitizer',    category: 'Hygiene',     unit: 'bottles', stock: 30,  minStock: 10 },
    { name: 'Laptop Stand',      category: 'Electronics', unit: 'pcs',     stock: 12,  minStock: 3  },
  ]

  for (const data of itemsData) {
    const existing = await prisma.item.findFirst({ where: { name: data.name, deletedAt: null } })
    if (!existing) {
      const item = await prisma.item.create({ data })
      if (data.stock > 0) {
        await prisma.transaction.create({
          data: { itemId: item.id, type: TransactionType.IN, qty: data.stock, reference: 'Initial Stock' },
        })
      }
    }
  }

  console.log('Seed complete.')
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
