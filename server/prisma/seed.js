/**
 * Database Seed Script
 * Pre-populates the platform with initial Super Admin, verified Healthcare Organization,
 * Departments, and Staff roles (Doctor, Lab Technician, Radiologist).
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting MediVault Database Seeding...');

  // 1. Super Admin
  const adminPasswordHash = await bcrypt.hash('Admin@123456', 12);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@medivault.com' },
    update: {},
    create: {
      email: 'admin@medivault.com',
      passwordHash: adminPasswordHash,
      firstName: 'System',
      lastName: 'Administrator',
      phone: '+91 9876543210',
      role: 'SUPER_ADMIN',
      isActive: true,
      isVerified: true,
    },
  });
  console.log(`✅ Super Admin created: ${superAdmin.email}`);

  // 2. Verified Organization (Apollo Multispeciality Hospital)
  const organization = await prisma.organization.upsert({
    where: { registrationNo: 'HOSP-APL-2026-001' },
    update: {},
    create: {
      name: 'Apollo Multispeciality Hospital',
      type: 'MULTISPECIALITY_HOSPITAL',
      registrationNo: 'HOSP-APL-2026-001',
      email: 'contact@apollohospital.com',
      phone: '+91 44 2829 0200',
      address: '21 Greams Lane, Thousand Lights',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600006',
      website: 'https://apollohospitals.example.com',
      isVerified: true,
      verifiedAt: new Date(),
      verifiedBy: superAdmin.id,
      isActive: true,
    },
  });
  console.log(`✅ Healthcare Organization created: ${organization.name}`);

  // 3. Departments
  const cardiology = await prisma.department.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: 'Cardiology',
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      name: 'Cardiology',
      description: 'Department of Heart and Cardiovascular Medicine',
      isActive: true,
    },
  });

  const pathology = await prisma.department.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: 'Pathology & Diagnostic Laboratory',
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      name: 'Pathology & Diagnostic Laboratory',
      description: 'Clinical biochemistry, hematology, and microbiological testing',
      isActive: true,
    },
  });

  const radiology = await prisma.department.upsert({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: 'Radiology & Imaging',
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      name: 'Radiology & Imaging',
      description: 'MRI, CT scan, Digital X-Ray and Ultrasound services',
      isActive: true,
    },
  });
  console.log('✅ Departments created: Cardiology, Pathology, Radiology');

  // 4. Hospital Administrator User
  const hospAdminPasswordHash = await bcrypt.hash('Hospital@123456', 12);
  const hospAdminUser = await prisma.user.upsert({
    where: { email: 'hospital.admin@apollo.com' },
    update: {},
    create: {
      email: 'hospital.admin@apollo.com',
      passwordHash: hospAdminPasswordHash,
      firstName: 'Rajesh',
      lastName: 'Kumar',
      phone: '+91 9840123456',
      role: 'HOSPITAL_ADMIN',
      isActive: true,
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      userId_organizationId: {
        userId: hospAdminUser.id,
        organizationId: organization.id,
      },
    },
    update: {},
    create: {
      userId: hospAdminUser.id,
      organizationId: organization.id,
      designation: 'Chief Medical Administrator',
      isActive: true,
    },
  });
  console.log(`✅ Hospital Admin created: ${hospAdminUser.email}`);

  // 5. Doctor User
  const doctorPasswordHash = await bcrypt.hash('Doctor@123456', 12);
  const doctorUser = await prisma.user.upsert({
    where: { email: 'dr.sharma@apollo.com' },
    update: {},
    create: {
      email: 'dr.sharma@apollo.com',
      passwordHash: doctorPasswordHash,
      firstName: 'Dr. Anand',
      lastName: 'Sharma',
      phone: '+91 9811223344',
      role: 'DOCTOR',
      isActive: true,
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      userId_organizationId: {
        userId: doctorUser.id,
        organizationId: organization.id,
      },
    },
    update: {},
    create: {
      userId: doctorUser.id,
      organizationId: organization.id,
      departmentId: cardiology.id,
      designation: 'Senior Consultant Cardiologist',
      specialization: 'Interventional Cardiology',
      licenseNo: 'MCI-TN-2015-84920',
      isActive: true,
    },
  });
  console.log(`✅ Doctor created: ${doctorUser.email}`);

  // 6. Laboratory Professional User
  const labTechPasswordHash = await bcrypt.hash('LabTech@123456', 12);
  const labTechUser = await prisma.user.upsert({
    where: { email: 'lab.tech@apollo.com' },
    update: {},
    create: {
      email: 'lab.tech@apollo.com',
      passwordHash: labTechPasswordHash,
      firstName: 'Priya',
      lastName: 'Nair',
      phone: '+91 9822334455',
      role: 'LAB_PROFESSIONAL',
      isActive: true,
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      userId_organizationId: {
        userId: labTechUser.id,
        organizationId: organization.id,
      },
    },
    update: {},
    create: {
      userId: labTechUser.id,
      organizationId: organization.id,
      departmentId: pathology.id,
      designation: 'Chief Clinical Laboratory Technologist',
      specialization: 'Clinical Biochemistry',
      licenseNo: 'LAB-TN-2018-4501',
      isActive: true,
    },
  });
  console.log(`✅ Lab Professional created: ${labTechUser.email}`);

  // 7. Radiology Professional User
  const radioTechPasswordHash = await bcrypt.hash('RadioTech@123456', 12);
  const radioTechUser = await prisma.user.upsert({
    where: { email: 'radio.tech@apollo.com' },
    update: {},
    create: {
      email: 'radio.tech@apollo.com',
      passwordHash: radioTechPasswordHash,
      firstName: 'Vikram',
      lastName: 'Rathore',
      phone: '+91 9833445566',
      role: 'RADIOLOGY_PROFESSIONAL',
      isActive: true,
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      userId_organizationId: {
        userId: radioTechUser.id,
        organizationId: organization.id,
      },
    },
    update: {},
    create: {
      userId: radioTechUser.id,
      organizationId: organization.id,
      departmentId: radiology.id,
      designation: 'Senior Radiologic Technologist',
      specialization: 'MRI & CT Scan',
      licenseNo: 'RAD-TN-2019-7812',
      isActive: true,
    },
  });
  console.log(`✅ Radiology Professional created: ${radioTechUser.email}`);

  console.log('🎉 Seeding successfully completed!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
