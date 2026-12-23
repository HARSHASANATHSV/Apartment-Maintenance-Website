/**
 * Anu Mithila Vana Apartment - Maintenance Management Seed Data & Schema
 * Pre-loaded with the two attached monthly ledger sheets:
 *   - November 2026 (28/11/2026)
 *   - December 2026 (20/12/2026)
 */
(function (global) {
  'use strict';

  const DEFAULT_EXPENSE_CATEGORIES = [
    { id: 'cat_electricity', name: 'Main Electricity Bill', defaultSplit: true, type: 'expense', icon: '⚡' },
    { id: 'cat_water', name: 'Water Bills', defaultSplit: true, type: 'expense', icon: '💧' },
    { id: 'cat_security', name: 'Security Salary', defaultSplit: true, type: 'expense', icon: '🛡️' },
    { id: 'cat_diesel', name: 'Generator Diesel', defaultSplit: true, type: 'expense', icon: '⛽' },
    { id: 'cat_housekeeping', name: 'Housekeeping', defaultSplit: true, type: 'expense', icon: '🧹' },
    { id: 'cat_solar', name: 'Solar Maintenance', defaultSplit: true, type: 'expense', icon: '☀️' },
    { id: 'cat_party_hall', name: 'Party Hall Booking', defaultSplit: true, type: 'income', icon: '🎉' },
    { id: 'cat_softener', name: 'Water Softener Maintenance', defaultSplit: true, type: 'expense', icon: '🧪' },
    { id: 'cat_painting', name: 'Painting', defaultSplit: true, type: 'expense', icon: '🎨' },
    { id: 'cat_plumbing', name: 'Plumbing', defaultSplit: true, type: 'expense', icon: '🔧' },
    { id: 'cat_electrical_repairs', name: 'Electrical Repairs', defaultSplit: true, type: 'expense', icon: '🔌' },
    { id: 'cat_cctv', name: 'CCTV Maintenance', defaultSplit: true, type: 'expense', icon: '📹' },
    { id: 'cat_lift', name: 'Lift Servicing', defaultSplit: true, type: 'expense', icon: '🛗' },
    { id: 'cat_common_purchases', name: 'Common-Area Purchases', defaultSplit: true, type: 'expense', icon: '🛒' }
  ];

  const DEFAULT_FLATS = [
    { flatNo: '001', floor: 'Ground', ownerName: 'Resident 001', phone: '9800000001', email: '', occupancy: 'Occupied', pin: '0010', active: true },
    { flatNo: '002', floor: 'Ground', ownerName: 'Resident 002', phone: '9800000002', email: '', occupancy: 'Occupied', pin: '0020', active: true },
    { flatNo: '003', floor: 'Ground', ownerName: 'Resident 003', phone: '9800000003', email: '', occupancy: 'Occupied', pin: '0030', active: true },
    { flatNo: '004', floor: 'Ground', ownerName: 'Resident 004', phone: '9800000004', email: '', occupancy: 'Occupied', pin: '0040', active: true },
    { flatNo: '101', floor: '1st Floor', ownerName: 'Resident 101', phone: '9800000101', email: '', occupancy: 'Occupied', pin: '1010', active: true },
    { flatNo: '102', floor: '1st Floor', ownerName: 'Resident 102', phone: '9800000102', email: '', occupancy: 'Vacant', pin: '1020', active: true },
    { flatNo: '103', floor: '1st Floor', ownerName: 'Resident 103', phone: '9800000103', email: '', occupancy: 'Occupied', pin: '1030', active: true },
    { flatNo: '104', floor: '1st Floor', ownerName: 'Resident 104', phone: '9800000104', email: '', occupancy: 'Occupied', pin: '1040', active: true },
    { flatNo: '201', floor: '2nd Floor', ownerName: 'Resident 201', phone: '9800000201', email: '', occupancy: 'Vacant', pin: '2010', active: true },
    { flatNo: '202', floor: '2nd Floor', ownerName: 'Resident 202', phone: '9800000202', email: '', occupancy: 'Occupied', pin: '2020', active: true },
    { flatNo: '203', floor: '2nd Floor', ownerName: 'Resident 203', phone: '9800000203', email: '', occupancy: 'Occupied', pin: '2030', active: true },
    { flatNo: '204', floor: '2nd Floor', ownerName: 'Resident 204', phone: '9800000204', email: '', occupancy: 'Occupied', pin: '2040', active: true },
    { flatNo: '301', floor: '3rd Floor', ownerName: 'Resident 301', phone: '9800000301', email: '', occupancy: 'Occupied', pin: '3010', active: true },
    { flatNo: '302', floor: '3rd Floor', ownerName: 'Resident 302', phone: '9800000302', email: '', occupancy: 'Occupied', pin: '3020', active: true },
    { flatNo: '303', floor: '3rd Floor', ownerName: 'Resident 303', phone: '9800000303', email: '', occupancy: 'Vacant', pin: '3030', active: true },
    { flatNo: '304', floor: '3rd Floor', ownerName: 'Resident 304', phone: '9800000304', email: '', occupancy: 'Occupied', pin: '3040', active: true },
    { flatNo: '401', floor: '4th Floor', ownerName: 'Resident 401', phone: '9800000401', email: '', occupancy: 'Occupied', pin: '4010', active: true },
    { flatNo: '402', floor: '4th Floor', ownerName: 'Resident 402', phone: '9800000402', email: '', occupancy: 'Occupied', pin: '4020', active: true },
    { flatNo: '403', floor: '4th Floor', ownerName: 'Resident 403', phone: '9800000403', email: '', occupancy: 'Vacant', pin: '4030', active: true },
    { flatNo: '404', floor: '4th Floor', ownerName: 'Resident 404', phone: '9800000404', email: '', occupancy: 'Vacant', pin: '4040', active: true }
  ];

  /**
   * Standard columns cloned independently per month so renaming, rearranging,
   * adding, or deleting columns in one month never affects historical months.
   */
  function createDefaultColumns() {
    return [
      { id: 'flatNo', label: 'Flat No', type: 'flatId', editable: true, core: true, width: '82px' },
      { id: 'prevReading', label: 'Prev Reading', type: 'number', editable: true, core: true, width: '105px' },
      { id: 'currReading', label: 'Curr Reading', type: 'number', editable: true, core: true, width: '105px' },
      { id: 'units', label: 'Units', type: 'computed_units', editable: true, core: true, width: '84px' },
      { id: 'elecCharge', label: 'Elec Charge (₹)', type: 'computed_elec', editable: true, core: true, width: '122px' },
      { id: 'commonShare', label: 'Maintenance / Common (₹)', type: 'computed_common', editable: true, core: true, width: '148px' },
      { id: 'additionalCharge', label: 'Additional (₹)', type: 'currency', editable: true, core: false, width: '112px' },
      { id: 'prevBalance', label: 'Prev Balance (₹)', type: 'currency', editable: true, core: true, width: '120px' },
      { id: 'totalDue', label: 'Total Due (₹)', type: 'computed_total', editable: false, core: true, width: '120px' },
      { id: 'paidAmount', label: 'Paid (₹)', type: 'currency', editable: true, core: true, width: '108px' },
      { id: 'balance', label: 'Balance (₹)', type: 'computed_balance', editable: false, core: true, width: '114px' },
      { id: 'status', label: 'Status', type: 'computed_status', editable: false, core: true, width: '94px' },
      { id: 'notes', label: 'Notes / Remarks', type: 'text', editable: true, core: false, width: '185px' }
    ];
  }

  function makeRow(flatNo, opts) {
    return Object.assign({
      id: 'row_' + flatNo,
      flatNo: flatNo,
      rowType: 'flat',
      prevReading: null,
      currReading: null,
      unitsOverride: null,
      elecOverride: null,
      commonOverride: null,
      additionalCharge: 0,
      prevBalance: 0,
      paidAmount: 0,
      notes: '',
      custom: {}
    }, opts || {});
  }

  // November 2026 Sheet (28/11/2026) — exact readings & figures from Image 1
  const novRows = [
    makeRow('001', { prevReading: 1438, currReading: 1789, paidAmount: 5108.5, notes: 'Sheet total rounded: 5108' }),
    makeRow('002', { prevReading: 0, currReading: 168, paidAmount: 3187, notes: '' }),
    makeRow('003', { prevReading: 0, currReading: 5, paidAmount: 1476, notes: 'Sheet total rounded: 1476' }),
    makeRow('004', { prevReading: 280, currReading: 399, paidAmount: 2672.5, notes: '' }),
    makeRow('101', { prevReading: 1231, currReading: 1499, paidAmount: 4237, notes: '' }),
    makeRow('102', { prevReading: null, currReading: null, paidAmount: 1423, notes: 'Unmetered; common + security billed' }),
    makeRow('103', { prevReading: 0, currReading: 52, elecOverride: 1500, paidAmount: 2923, notes: '52 units (546); fixed elec Rs.1500 billed' }),
    makeRow('104', { prevReading: null, currReading: null, elecOverride: 2000, paidAmount: 3423, notes: 'Unmetered fixed elec Rs.2000' }),
    makeRow('201', { prevReading: null, currReading: null, paidAmount: 1423, notes: 'Unmetered; common + security billed' }),
    makeRow('202', { prevReading: 308, currReading: 308, elecOverride: 1500, paidAmount: 2923, notes: 'Reading 308; fixed elec Rs.1500' }),
    makeRow('203', { prevReading: 0, currReading: 36, elecOverride: 1500, paidAmount: 2923, notes: '36 units (378); fixed elec Rs.1500 billed' }),
    makeRow('204', { prevReading: 769, currReading: 946, paidAmount: 3281.5, notes: '' }),
    makeRow('301', { prevReading: 336, currReading: 496, paidAmount: 3103, notes: '' }),
    makeRow('302', { prevReading: 563, currReading: 687, paidAmount: 2725, notes: '' }),
    makeRow('303', { prevReading: null, currReading: null, paidAmount: 1423, notes: 'Unmetered; common + security billed' }),
    makeRow('304', { prevReading: 0, currReading: 182, paidAmount: 3334, notes: '' }),
    makeRow('401', { prevReading: 1798, currReading: 2074, paidAmount: 4321, notes: '' }),
    makeRow('402', { prevReading: 0, currReading: 231, paidAmount: 3848.5, notes: 'Meter split on sheet: 80 + 151 = 231' }),
    makeRow('403', { prevReading: null, currReading: null, commonOverride: 0, paidAmount: 0, notes: 'Blank / not billed on Nov 28 sheet' }),
    makeRow('404', { prevReading: null, currReading: null, commonOverride: 0, paidAmount: 0, notes: 'Blank / not billed on Nov 28 sheet' })
  ];

  // December 2026 Sheet (20/12/2026) — exact readings & figures from Image 2
  const decRows = [
    makeRow('001', { prevReading: 1789, currReading: 2030, paidAmount: 0, notes: '' }),
    makeRow('002', { prevReading: 168, currReading: 341, paidAmount: 0, notes: '' }),
    makeRow('003', { prevReading: 5, currReading: 241, paidAmount: 0, notes: '' }),
    makeRow('004', { prevReading: 399, currReading: 472, paidAmount: 0, notes: '' }),
    makeRow('101', { prevReading: 1499, currReading: 1679, paidAmount: 0, notes: '' }),
    makeRow('102', { prevReading: null, currReading: null, paidAmount: 0, notes: 'Unmetered; common maintenance billed' }),
    makeRow('103', { prevReading: 52, currReading: 181, paidAmount: 0, notes: '' }),
    makeRow('104', { prevReading: null, currReading: null, elecOverride: 1500, paidAmount: 0, notes: '*104 Fixed electricity Rs.1500' }),
    makeRow('201', { prevReading: null, currReading: null, paidAmount: 0, notes: 'Unmetered; common maintenance billed' }),
    makeRow('202', { prevReading: 308, currReading: 308, elecOverride: 1500, paidAmount: 0, notes: '*202 Fixed electricity Rs.1500 (same reading 308)' }),
    makeRow('203', { prevReading: 36, currReading: 141, paidAmount: 0, notes: '' }),
    makeRow('204', { prevReading: 946, currReading: 1059, paidAmount: 0, notes: '' }),
    makeRow('301', { prevReading: 496, currReading: 640, paidAmount: 0, notes: '' }),
    makeRow('302', { prevReading: 687, currReading: 768, paidAmount: 0, notes: '' }),
    makeRow('303', { prevReading: null, currReading: null, paidAmount: 0, notes: 'Unmetered; common maintenance billed' }),
    makeRow('304', { prevReading: 182, currReading: 342, paidAmount: 0, notes: '' }),
    makeRow('401', { prevReading: 2074, currReading: 2267, paidAmount: 0, notes: '' }),
    makeRow('402', { prevReading: 231, currReading: 260, unitsOverride: 180, paidAmount: 0, notes: '*402 Sheet revised 29u (304.5) -> 180u (1890); total elec 24084' }),
    makeRow('403', { prevReading: null, currReading: null, paidAmount: 0, notes: 'Unmetered; common maintenance billed' }),
    makeRow('404', { prevReading: null, currReading: null, paidAmount: 0, notes: 'Unmetered; common maintenance billed' })
  ];

  const DEFAULT_EXPENDITURES = [
    // November 2026 (28/11/2026)
    {
      id: 'exp_2026_11_elec',
      monthKey: '2026-11',
      date: '2026-11-28',
      categoryId: 'cat_electricity',
      categoryName: 'Main Electricity Bill',
      type: 'expense',
      amount: 42425,
      includeInSplit: true,
      vendor: 'BESCOM / Utility Board',
      paymentMode: 'Bank Transfer',
      refNo: 'BESCOM-NOV26',
      notes: 'Total apartment electricity bill before Rs.6,000 pending adjustment; Common meter reading 1125 units (Rs.11,812.50)'
    },
    {
      id: 'exp_2026_11_pending_adj',
      monthKey: '2026-11',
      date: '2026-11-28',
      categoryId: 'cat_electricity',
      categoryName: 'Main Electricity Bill',
      type: 'income',
      amount: 6000,
      includeInSplit: true,
      vendor: 'Pending / Credit Adjustment',
      paymentMode: 'Adjustment',
      refNo: 'ADJ-NOV26',
      notes: 'Pending deduction (-) Rs.6,000 as recorded on 28/11/2026 sheet (Net bill = Rs.36,425)'
    },
    {
      id: 'exp_2026_11_water',
      monthKey: '2026-11',
      date: '2026-11-28',
      categoryId: 'cat_water',
      categoryName: 'Water Bills',
      type: 'expense',
      amount: 9102,
      includeInSplit: true,
      vendor: 'BWSSB / Water Supply',
      paymentMode: 'UPI / Bank',
      refNo: 'WATER-NOV26',
      notes: 'Monthly apartment water bill (Rs.9,102)'
    },
    {
      id: 'exp_2026_11_security',
      monthKey: '2026-11',
      date: '2026-11-28',
      categoryId: 'cat_security',
      categoryName: 'Security Salary',
      type: 'expense',
      amount: 12000,
      includeInSplit: true,
      vendor: 'Apartment Security Staff',
      paymentMode: 'Cash / UPI',
      refNo: 'SEC-NOV26',
      notes: 'Security salary Rs.12,000 (Rs.600 per flat across 20 flats)'
    },
    // December 2026 (20/12/2026)
    {
      id: 'exp_2026_12_elec',
      monthKey: '2026-12',
      date: '2026-12-20',
      categoryId: 'cat_electricity',
      categoryName: 'Main Electricity Bill',
      type: 'expense',
      amount: 52024,
      includeInSplit: true,
      vendor: 'BESCOM / Utility Board',
      paymentMode: 'Bank Transfer',
      refNo: 'BESCOM-DEC26',
      notes: 'Total apartment electricity bill (Rs.52,024) as per 20/12/2026 ledger'
    },
    {
      id: 'exp_2026_12_water',
      monthKey: '2026-12',
      date: '2026-12-20',
      categoryId: 'cat_water',
      categoryName: 'Water Bills',
      type: 'expense',
      amount: 9102,
      includeInSplit: true,
      vendor: 'BWSSB / Water Supply',
      paymentMode: 'UPI / Bank',
      refNo: 'WATER-DEC26',
      notes: 'Monthly apartment water bill (Rs.9,102)'
    },
    {
      id: 'exp_2026_12_security',
      monthKey: '2026-12',
      date: '2026-12-20',
      categoryId: 'cat_security',
      categoryName: 'Security Salary',
      type: 'expense',
      amount: 12000,
      includeInSplit: true,
      vendor: 'Apartment Security Staff',
      paymentMode: 'Cash / UPI',
      refNo: 'SEC-DEC26',
      notes: 'Security salary Rs.12,000'
    }
  ];

  const DEFAULT_TRANSACTIONS = [
    { id: 'txn_nov_001', date: '2026-11-30', monthKey: '2026-11', flatNo: '001', kind: 'payment', amount: 5108.5, mode: 'UPI', receiptNo: 'AMV-2611-001', reference: 'UPI/NOV/001', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_002', date: '2026-11-30', monthKey: '2026-11', flatNo: '002', kind: 'payment', amount: 3187, mode: 'UPI', receiptNo: 'AMV-2611-002', reference: 'UPI/NOV/002', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_003', date: '2026-11-30', monthKey: '2026-11', flatNo: '003', kind: 'payment', amount: 1476, mode: 'UPI', receiptNo: 'AMV-2611-003', reference: 'UPI/NOV/003', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_004', date: '2026-11-30', monthKey: '2026-11', flatNo: '004', kind: 'payment', amount: 2672.5, mode: 'Bank Transfer', receiptNo: 'AMV-2611-004', reference: 'NEFT/NOV/004', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_101', date: '2026-11-30', monthKey: '2026-11', flatNo: '101', kind: 'payment', amount: 4237, mode: 'UPI', receiptNo: 'AMV-2611-101', reference: 'UPI/NOV/101', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_102', date: '2026-12-01', monthKey: '2026-11', flatNo: '102', kind: 'payment', amount: 1423, mode: 'Bank Transfer', receiptNo: 'AMV-2611-102', reference: 'IMPS/NOV/102', notes: 'Nov 2026 common maintenance settled' },
    { id: 'txn_nov_103', date: '2026-12-01', monthKey: '2026-11', flatNo: '103', kind: 'payment', amount: 2923, mode: 'UPI', receiptNo: 'AMV-2611-103', reference: 'UPI/NOV/103', notes: 'Nov 2026 maintenance & fixed elec settled' },
    { id: 'txn_nov_104', date: '2026-12-01', monthKey: '2026-11', flatNo: '104', kind: 'payment', amount: 3423, mode: 'UPI', receiptNo: 'AMV-2611-104', reference: 'UPI/NOV/104', notes: 'Nov 2026 maintenance & fixed elec settled' },
    { id: 'txn_nov_201', date: '2026-12-01', monthKey: '2026-11', flatNo: '201', kind: 'payment', amount: 1423, mode: 'Bank Transfer', receiptNo: 'AMV-2611-201', reference: 'NEFT/NOV/201', notes: 'Nov 2026 common maintenance settled' },
    { id: 'txn_nov_202', date: '2026-12-01', monthKey: '2026-11', flatNo: '202', kind: 'payment', amount: 2923, mode: 'UPI', receiptNo: 'AMV-2611-202', reference: 'UPI/NOV/202', notes: 'Nov 2026 maintenance & fixed elec settled' },
    { id: 'txn_nov_203', date: '2026-12-01', monthKey: '2026-11', flatNo: '203', kind: 'payment', amount: 2923, mode: 'UPI', receiptNo: 'AMV-2611-203', reference: 'UPI/NOV/203', notes: 'Nov 2026 maintenance & fixed elec settled' },
    { id: 'txn_nov_204', date: '2026-12-02', monthKey: '2026-11', flatNo: '204', kind: 'payment', amount: 3281.5, mode: 'UPI', receiptNo: 'AMV-2611-204', reference: 'UPI/NOV/204', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_301', date: '2026-12-02', monthKey: '2026-11', flatNo: '301', kind: 'payment', amount: 3103, mode: 'UPI', receiptNo: 'AMV-2611-301', reference: 'UPI/NOV/301', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_302', date: '2026-12-02', monthKey: '2026-11', flatNo: '302', kind: 'payment', amount: 2725, mode: 'Cash', receiptNo: 'AMV-2611-302', reference: 'CASH/NOV/302', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_303', date: '2026-12-02', monthKey: '2026-11', flatNo: '303', kind: 'payment', amount: 1423, mode: 'Bank Transfer', receiptNo: 'AMV-2611-303', reference: 'NEFT/NOV/303', notes: 'Nov 2026 common maintenance settled' },
    { id: 'txn_nov_304', date: '2026-12-02', monthKey: '2026-11', flatNo: '304', kind: 'payment', amount: 3334, mode: 'UPI', receiptNo: 'AMV-2611-304', reference: 'UPI/NOV/304', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_401', date: '2026-12-03', monthKey: '2026-11', flatNo: '401', kind: 'payment', amount: 4321, mode: 'UPI', receiptNo: 'AMV-2611-401', reference: 'UPI/NOV/401', notes: 'Nov 2026 maintenance & electricity settled' },
    { id: 'txn_nov_402', date: '2026-12-03', monthKey: '2026-11', flatNo: '402', kind: 'payment', amount: 3848.5, mode: 'UPI', receiptNo: 'AMV-2611-402', reference: 'UPI/NOV/402', notes: 'Nov 2026 maintenance & electricity settled' }
  ];

  const DEFAULT_CCTV = [
    { id: 'cam_1', cameraNo: 'CAM-01', location: 'Main Entrance Gate', channel: 'CH-1', type: '4MP IP Bullet', status: 'Online', lastChecked: '2026-12-15', storageDays: 30, vendor: 'SecureVision Systems', notes: 'Covers main gate entry & security cabin' },
    { id: 'cam_2', cameraNo: 'CAM-02', location: 'Stilt Parking East', channel: 'CH-2', type: '4MP IP Dome', status: 'Online', lastChecked: '2026-12-15', storageDays: 30, vendor: 'SecureVision Systems', notes: 'Covers ground parking slots 001-204' },
    { id: 'cam_3', cameraNo: 'CAM-03', location: 'Stilt Parking West & Lift Lobby', channel: 'CH-3', type: '4MP IP Dome', status: 'Online', lastChecked: '2026-12-15', storageDays: 30, vendor: 'SecureVision Systems', notes: 'Covers lift entrance and staircase' },
    { id: 'cam_4', cameraNo: 'CAM-04', location: 'Generator & Sump Area', channel: 'CH-4', type: '4MP IP Bullet', status: 'Online', lastChecked: '2026-12-15', storageDays: 30, vendor: 'SecureVision Systems', notes: 'Covers DG set and water softener plant' }
  ];

  const DEFAULT_ASSET_LOGS = [
    { id: 'asset_1', assetName: 'Passenger Lift (6-Person)', category: 'Lift Servicing', vendor: 'Elevator Care AMC', contact: '9845001122', lastService: '2026-11-18', nextDue: '2026-12-28', cost: 0, status: 'Due Soon', notes: 'Monthly preventive inspection & oiling' },
    { id: 'asset_2', assetName: 'DG Backup Generator (40 kVA)', category: 'Generator Diesel', vendor: 'PowerGen Services', contact: '9845002233', lastService: '2026-11-10', nextDue: '2027-02-10', cost: 0, status: 'Up to Date', notes: 'Check diesel level weekly; log diesel refill in Expenditures' },
    { id: 'asset_3', assetName: 'Water Softener Plant', category: 'Water Softener Maintenance', vendor: 'AquaPure Solutions', contact: '9845003344', lastService: '2026-11-25', nextDue: '2026-12-25', cost: 0, status: 'Due Soon', notes: 'Regeneration salt & resin backwash check' },
    { id: 'asset_4', assetName: 'Rooftop Solar System', category: 'Solar Maintenance', vendor: 'SunGrid Tech', contact: '9845004455', lastService: '2026-10-20', nextDue: '2027-01-20', cost: 0, status: 'Up to Date', notes: 'Panel cleaning & inverter output verification' },
    { id: 'asset_5', assetName: 'CCTV NVR & 4 Cameras', category: 'CCTV Maintenance', vendor: 'SecureVision Systems', contact: '9845005566', lastService: '2026-12-15', nextDue: '2027-03-15', cost: 0, status: 'Up to Date', notes: '2TB HDD recording healthy, 30-day retention' }
  ];

  function createSeedState() {
    return {
      version: 1,
      apartment: {
        name: 'Anu Mithila Vana Apartment',
        subtitle: '20-Flat Residential Maintenance & Utility Ledger',
        address: 'Anu Mithila Vana Apartment Association',
        upiId: 'anumithilavana@upi',
        bankDetails: 'Association Maintenance A/C (Update in Flats & Rates)',
        adminUser: 'admin',
        adminPin: 'admin123',
        defaultUnitRate: 10.5,
        defaultRounding: 'nearest_1',
        googleAppsScriptUrl: '',
        googleSheetCsvUrl: ''
      },
      flats: JSON.parse(JSON.stringify(DEFAULT_FLATS)),
      expenseCategories: JSON.parse(JSON.stringify(DEFAULT_EXPENSE_CATEGORIES)),
      months: {
        '2026-11': {
          key: '2026-11',
          label: 'November 2026',
          sheetDate: '2026-11-28',
          unitRate: 10.5,
          flatCount: 20,
          rounding: 'nearest_1',
          commonMeterReading: 1125,
          commonPoolAdjustment: -924.5,
          locked: true,
          notes: 'Seeded from 28/11/2026 handwritten sheet. Includes -Rs.6,000 electricity pending deduction and exact sheet reconciliation (-Rs.924.50 for 103/203 fixed vs metered overlap) matching Rs.823 + Rs.600 = Rs.1,423 common share.',
          columns: createDefaultColumns(),
          rows: JSON.parse(JSON.stringify(novRows))
        },
        '2026-12': {
          key: '2026-12',
          label: 'December 2026',
          sheetDate: '2026-12-20',
          unitRate: 10.5,
          flatCount: 20,
          rounding: 'nearest_1',
          commonMeterReading: null,
          commonPoolAdjustment: 0,
          locked: false,
          notes: 'Seeded from 20/12/2026 handwritten sheet. Total Utility Rs.73,126 - Flat Elec Rs.24,084 = Rs.49,042 / 20 = Rs.2,452 per flat.',
          columns: createDefaultColumns(),
          rows: JSON.parse(JSON.stringify(decRows))
        }
      },
      monthOrder: ['2026-11', '2026-12'],
      expenditures: JSON.parse(JSON.stringify(DEFAULT_EXPENDITURES)),
      transactions: JSON.parse(JSON.stringify(DEFAULT_TRANSACTIONS)),
      cctvCameras: JSON.parse(JSON.stringify(DEFAULT_CCTV)),
      assetLogs: JSON.parse(JSON.stringify(DEFAULT_ASSET_LOGS))
    };
  }

  /**
   * Pure calculation helper: computes all row fields and month-level totals
   * for any month snapshot + expenditure list without mutating stored history.
   */
  function calculateMonth(month, expenditures) {
    const rate = Number(month.unitRate) || 0;
    const flatCount = Math.max(1, Number(month.flatCount) || 20);
    const monthExps = (expenditures || []).filter(function (e) {
      return e.monthKey === month.key && e.includeInSplit !== false;
    });

    let totalExpenses = 0;
    let totalIncomeCredits = 0;
    monthExps.forEach(function (e) {
      const amt = Number(e.amount) || 0;
      if (e.type === 'income') {
        totalIncomeCredits += amt;
      } else {
        totalExpenses += amt;
      }
    });
    const netCommonExpenses = totalExpenses - totalIncomeCredits;

    // 1. Compute units and individual flat electricity charges
    const rowResults = month.rows.map(function (row) {
      const prev = row.prevReading !== null && row.prevReading !== '' && !isNaN(Number(row.prevReading))
        ? Number(row.prevReading) : null;
      const curr = row.currReading !== null && row.currReading !== '' && !isNaN(Number(row.currReading))
        ? Number(row.currReading) : null;

      let units = 0;
      if (row.unitsOverride !== null && row.unitsOverride !== '' && !isNaN(Number(row.unitsOverride))) {
        units = Number(row.unitsOverride);
      } else if (prev !== null && curr !== null) {
        units = Math.max(0, curr - prev);
      }

      let elecCharge = 0;
      if (row.elecOverride !== null && row.elecOverride !== '' && !isNaN(Number(row.elecOverride))) {
        elecCharge = Number(row.elecOverride);
      } else {
        elecCharge = round2(units * rate);
      }

      return {
        row: row,
        prevReading: prev,
        currReading: curr,
        units: units,
        elecCharge: elecCharge
      };
    });

    const totalFlatElec = round2(rowResults.reduce(function (sum, r) {
      return sum + (r.row.rowType === 'common' ? 0 : r.elecCharge);
    }, 0));

    const poolAdjustment = Number(month.commonPoolAdjustment) || 0;
    const rawCommonPool = netCommonExpenses - totalFlatElec + poolAdjustment;
    let commonSharePerFlat = rawCommonPool / flatCount;
    if (month.rounding === 'nearest_1') {
      commonSharePerFlat = Math.round(commonSharePerFlat);
    } else if (month.rounding === 'floor_1') {
      commonSharePerFlat = Math.floor(commonSharePerFlat);
    } else {
      commonSharePerFlat = round2(commonSharePerFlat);
    }

    // Identify any custom additive currency columns
    const customAdditiveCols = (month.columns || []).filter(function (c) {
      return c.isCustom && c.type === 'currency' && c.addToTotal;
    });

    let totalUnits = 0;
    let totalCommonBilled = 0;
    let totalAdditional = 0;
    let totalPrevBalance = 0;
    let totalBilled = 0;
    let totalPaid = 0;
    let totalOutstanding = 0;

    const computedRows = rowResults.map(function (r) {
      const row = r.row;
      const commonShare = (row.commonOverride !== null && row.commonOverride !== '' && !isNaN(Number(row.commonOverride)))
        ? Number(row.commonOverride)
        : (row.rowType === 'common' ? 0 : commonSharePerFlat);

      let customAddSum = 0;
      customAdditiveCols.forEach(function (col) {
        const val = row.custom ? Number(row.custom[col.id]) : 0;
        if (!isNaN(val)) customAddSum += val;
      });

      const additionalCharge = round2((Number(row.additionalCharge) || 0) + customAddSum);
      const prevBalance = round2(Number(row.prevBalance) || 0);
      const totalDue = round2(r.elecCharge + commonShare + additionalCharge + prevBalance);
      const paidAmount = round2(Number(row.paidAmount) || 0);
      const balance = round2(totalDue - paidAmount);

      let status = 'Pending';
      if (totalDue <= 0 && balance <= 0) {
        status = 'Settled';
      } else if (balance <= 0.5) {
        status = 'Paid';
      } else if (paidAmount > 0) {
        status = 'Partial';
      }

      if (row.rowType !== 'common') {
        totalUnits += r.units;
        totalCommonBilled = round2(totalCommonBilled + commonShare);
        totalAdditional = round2(totalAdditional + additionalCharge);
        totalPrevBalance = round2(totalPrevBalance + prevBalance);
        totalBilled = round2(totalBilled + totalDue);
        totalPaid = round2(totalPaid + paidAmount);
        totalOutstanding = round2(totalOutstanding + balance);
      }

      return {
        id: row.id,
        flatNo: row.flatNo,
        rowType: row.rowType || 'flat',
        prevReading: r.prevReading,
        currReading: r.currReading,
        units: r.units,
        unitsOverride: row.unitsOverride,
        elecCharge: r.elecCharge,
        elecOverride: row.elecOverride,
        commonShare: commonShare,
        commonOverride: row.commonOverride,
        additionalCharge: additionalCharge,
        rawAdditionalCharge: Number(row.additionalCharge) || 0,
        prevBalance: prevBalance,
        totalDue: totalDue,
        paidAmount: paidAmount,
        balance: balance,
        status: status,
        notes: row.notes || '',
        custom: row.custom || {}
      };
    });

    return {
      monthKey: month.key,
      label: month.label,
      unitRate: rate,
      flatCount: flatCount,
      totalExpenses: round2(totalExpenses),
      totalIncomeCredits: round2(totalIncomeCredits),
      netCommonExpenses: round2(netCommonExpenses),
      totalFlatElec: totalFlatElec,
      poolAdjustment: poolAdjustment,
      rawCommonPool: round2(rawCommonPool),
      commonSharePerFlat: commonSharePerFlat,
      totalUnits: round2(totalUnits),
      totalCommonBilled: totalCommonBilled,
      totalAdditional: totalAdditional,
      totalPrevBalance: totalPrevBalance,
      totalBilled: totalBilled,
      totalPaid: totalPaid,
      totalOutstanding: totalOutstanding,
      rows: computedRows
    };
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  global.AMVSeed = {
    DEFAULT_EXPENSE_CATEGORIES: DEFAULT_EXPENSE_CATEGORIES,
    DEFAULT_FLATS: DEFAULT_FLATS,
    createDefaultColumns: createDefaultColumns,
    createSeedState: createSeedState,
    calculateMonth: calculateMonth,
    round2: round2
  };
})(window);
