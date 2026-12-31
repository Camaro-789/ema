/**
 * Datos puros del cat?logo de tipos (presets y atenuaci?n nominal).
 * Extra?do del antiguo ftth-tipos.js (UI legacy eliminada).
 */


export const PRESETS_CABLE = [
    { id: 'custom', nombre: 'Personalizado / Manual', estructura: 'con_buffer' },
    // Drops de acceso (sin buffer)
    { id: 'drop_1h', nombre: 'Drop 1 Hilo (Flat / Fig. 8 - Acceso)', estructura: 'drop', total_hilos: 1, codigo: 'DROP 1H FLAT', marca: 'Genérico', modelo: 'GJXH-1B', atenuacion: '0.35', nivel: 'acceso', colorImp: '#0284c7', grosorImp: '3.0', desc: 'Cable drop monomodo 1 hilo G.657A2 para acometida de clientes.' },
    { id: 'drop_2h', nombre: 'Drop 2 Hilos (Flat / Fig. 8 - Acceso)', estructura: 'drop', total_hilos: 2, codigo: 'DROP 2H FLAT', marca: 'Genérico', modelo: 'GJXH-2B', atenuacion: '0.35', nivel: 'acceso', colorImp: '#0284c7', grosorImp: '3.2', desc: 'Cable drop monomodo 2 hilos para acometida residencial o comercial.' },
    { id: 'drop_4h', nombre: 'Drop 4 Hilos (Flat / Redondo)', estructura: 'drop', total_hilos: 4, codigo: 'DROP 4H', marca: 'Genérico', modelo: 'GJXFH-4B', atenuacion: '0.35', nivel: 'acceso', colorImp: '#0ea5e9', grosorImp: '3.5', desc: 'Cable drop 4 hilos para edificios o clientes especiales.' },
    { id: 'drop_6h', nombre: 'Drop 6 Hilos (Compacto)', estructura: 'drop', total_hilos: 6, codigo: 'DROP 6H', marca: 'Genérico', modelo: 'GJYXFCH-6B', atenuacion: '0.35', nivel: 'acceso', colorImp: '#0ea5e9', grosorImp: '3.8', desc: 'Cable drop 6 hilos compacto.' },
    { id: 'drop_8h', nombre: 'Drop 8 Hilos (Compacto)', estructura: 'drop', total_hilos: 8, codigo: 'DROP 8H', marca: 'Genérico', modelo: 'GJYXFCH-8B', atenuacion: '0.35', nivel: 'acceso', colorImp: '#0284c7', grosorImp: '4.0', desc: 'Cable drop 8 hilos para distribución compacta.' },
    // Cables con buffer (ASU / ADSS / GYTY)
    { id: 'asu_6h', nombre: 'ASU 06 Hilos (1 Buffer × 6)', estructura: 'con_buffer', looses: 1, fibras: 6, perfil: 'eia598a', codigo: 'ASU 6H 1B', marca: 'Genérico', modelo: 'ASU-6FO', atenuacion: '0.35', nivel: 'derivaciones', colorImp: '#10b981', grosorImp: '4.5', desc: 'Cable dieléctrico autosoportado ASU 6 hilos monomodo G.652D.' },
    { id: 'asu_12h', nombre: 'ASU 12 Hilos (1 Buffer × 12)', estructura: 'con_buffer', looses: 1, fibras: 12, perfil: 'eia598a', codigo: 'ASU 12H 1B', marca: 'Genérico', modelo: 'ASU-12FO', atenuacion: '0.35', nivel: 'derivaciones', colorImp: '#10b981', grosorImp: '5.0', desc: 'Cable ASU 12 fibras monomodo G.652D 1 loose.' },
    { id: 'adss_24h', nombre: 'ADSS 24 Hilos (2 Buffers × 12)', estructura: 'con_buffer', looses: 2, fibras: 24, perfil: 'eia598a', codigo: 'ADSS 24H 2B', marca: 'Genérico', modelo: 'ADSS-24FO', atenuacion: '0.35', nivel: 'derivaciones', colorImp: '#059669', grosorImp: '5.5', desc: 'Cable autosoportado ADSS 24 hilos (2 looses de 12 fibras).' },
    { id: 'adss_48h', nombre: 'ADSS 48 Hilos (4 Buffers × 12)', estructura: 'con_buffer', looses: 4, fibras: 48, perfil: 'eia598a', codigo: 'ADSS 48H 4B', marca: 'Genérico', modelo: 'ADSS-48FO', atenuacion: '0.35', nivel: 'troncal', colorImp: '#1d4ed8', grosorImp: '6.0', desc: 'Cable troncal ADSS 48 hilos (4 looses de 12 fibras).' },
    { id: 'adss_72h', nombre: 'ADSS 72 Hilos (6 Buffers × 12)', estructura: 'con_buffer', looses: 6, fibras: 72, perfil: 'eia598a', codigo: 'ADSS 72H 6B', marca: 'Genérico', modelo: 'ADSS-72FO', atenuacion: '0.35', nivel: 'troncal', colorImp: '#1e40af', grosorImp: '6.5', desc: 'Cable troncal ADSS 72 fibras (6 looses de 12 fibras).' },
    { id: 'adss_96h', nombre: 'ADSS 96 Hilos (8 Buffers × 12)', estructura: 'con_buffer', looses: 8, fibras: 96, perfil: 'eia598a', codigo: 'ADSS 96H 8B', marca: 'Genérico', modelo: 'ADSS-96FO', atenuacion: '0.35', nivel: 'troncal', colorImp: '#1e3a8a', grosorImp: '7.0', desc: 'Cable troncal ADSS 96 fibras (8 looses de 12 fibras).' },
    { id: 'adss_144h', nombre: 'ADSS 144 Hilos (12 Buffers × 12)', estructura: 'con_buffer', looses: 12, fibras: 144, perfil: 'eia598a', codigo: 'ADSS 144H 12B', marca: 'Genérico', modelo: 'ADSS-144FO', atenuacion: '0.35', nivel: 'troncal', colorImp: '#0f172a', grosorImp: '7.5', desc: 'Cable troncal ADSS 144 fibras (12 looses de 12 fibras).' },
    { id: 'adss_288h', nombre: 'ADSS 288 Hilos (24 Buffers × 12)', estructura: 'con_buffer', looses: 24, fibras: 288, perfil: 'eia598a', codigo: 'ADSS 288H 24B', marca: 'Genérico', modelo: 'ADSS-288FO', atenuacion: '0.35', nivel: 'troncal', colorImp: '#000000', grosorImp: '8.0', desc: 'Gran troncal ADSS 288 fibras (24 looses de 12 fibras).' }
  ];

export const PRESETS_OLT = [
    {
      id: 'custom',
      nombre: 'Personalizado / Manual',
      marca: '',
      modelo: '',
      codigo: '',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 8,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 8P', puertos: 8, indice: 1, potencia: 6 }],
      descripcion: ''
    },
    // ── MINI OLTs ──
    {
      id: 'mini_gpon_1p',
      nombre: 'Mini OLT GPON 1P (1U Compacto)',
      marca: 'Generic / OEM',
      modelo: 'MINI-GPON-1P',
      codigo: 'MINI-GPON-1P',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 1,
      puertos_sfp: 1,
      puertos_rj45_datos: 1,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 1P', puertos: 1, indice: 1, potencia: 6 }],
      descripcion: 'Mini OLT GPON 1 puerto PON (hasta 128 ONUs), 1 GE SFP, 1 GE RJ45, 1 MGMT + 1 CONSOLE'
    },
    {
      id: 'mini_epon_2p',
      nombre: 'Mini OLT EPON 2P (1U Compacto)',
      marca: 'Generic / OEM',
      modelo: 'MINI-EPON-2P',
      codigo: 'MINI-EPON-2P',
      tecnologia: 'EPON',
      formato: 'compacto',
      puertos_pon: 2,
      puertos_sfp: 2,
      puertos_rj45_datos: 2,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 64,
      potencia: 4,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'EPON 2P', puertos: 2, indice: 1, potencia: 4 }],
      descripcion: 'Mini OLT EPON 2 puertos PON (hasta 128 ONUs), 2 GE SFP, 2 GE RJ45, 1 MGMT + 1 CONSOLE'
    },
    // ── HSGQ / HGS ──
    {
      id: 'hsgq_e04r',
      nombre: 'HSGQ-E04R (4P EPON, 1U)',
      marca: 'HSGQ',
      modelo: 'HSGQ-E04R',
      codigo: 'HSGQ-E04R',
      tecnologia: 'EPON',
      formato: 'compacto',
      puertos_pon: 4,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 64,
      potencia: 4,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'EPON 4P', puertos: 4, indice: 1, potencia: 4 }],
      descripcion: 'OLT 1U Pizza-box EPON 4 puertos PON (hasta 256 ONUs), 4 GE SFP, 4 GE RJ45, 1 MGMT + 1 CONSOLE'
    },
    {
      id: 'hsgq_e08r',
      nombre: 'HSGQ-E08R (8P EPON, 1U)',
      marca: 'HSGQ',
      modelo: 'HSGQ-E08R',
      codigo: 'HSGQ-E08R',
      tecnologia: 'EPON',
      formato: 'compacto',
      puertos_pon: 8,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 64,
      potencia: 4,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'EPON 8P', puertos: 8, indice: 1, potencia: 4 }],
      descripcion: 'OLT 1U Pizza-box EPON 8 puertos PON (hasta 512 ONUs), 4 GE SFP, 4 GE RJ45, 1 MGMT + 1 CONSOLE'
    },
    {
      id: 'hsgq_g04r',
      nombre: 'HSGQ-G04R (4P GPON, 1U)',
      marca: 'HSGQ',
      modelo: 'HSGQ-G04R',
      codigo: 'HSGQ-G04R',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 4,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 4P', puertos: 4, indice: 1, potencia: 6 }],
      descripcion: 'OLT 1U Pizza-box GPON 4 puertos PON (hasta 512 ONUs), 4 SFP/SFP+, 4 GE RJ45, 1 MGMT + 1 CONSOLE'
    },
    {
      id: 'hsgq_g08r',
      nombre: 'HSGQ-G08R (8P GPON, 1U)',
      marca: 'HSGQ',
      modelo: 'HSGQ-G08R',
      codigo: 'HSGQ-G08R',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 8,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 8P', puertos: 8, indice: 1, potencia: 6 }],
      descripcion: 'OLT 1U Pizza-box GPON 8 puertos PON (hasta 1024 ONUs), 4 SFP (2 GE + 2 10GE SFP+), 4 GE RJ45, 1 MGMT + 1 CONSOLE'
    },
    {
      id: 'hsgq_g16r',
      nombre: 'HSGQ-G16R (16P GPON, 1U)',
      marca: 'HSGQ',
      modelo: 'HSGQ-G16R',
      codigo: 'HSGQ-G16R',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 16,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 16P', puertos: 16, indice: 1, potencia: 6 }],
      descripcion: 'OLT 1U Pizza-box GPON 16 puertos PON (hasta 2048 ONUs), 4 10GE SFP+, 4 GE RJ45, 1 MGMT + 1 CONSOLE'
    },
    // ── V-SOL EPON / GPON ──
    {
      id: 'vsol_1600d_mini',
      nombre: 'V-SOL V1600D-MINI (4P EPON, 1U)',
      marca: 'V-SOL',
      modelo: 'V1600D-MINI',
      codigo: 'VSOL-V1600D-MINI',
      tecnologia: 'EPON',
      formato: 'compacto',
      puertos_pon: 4,
      puertos_sfp: 0,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 64,
      potencia: 4,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'EPON 4P', puertos: 4, indice: 1, potencia: 4 }],
      descripcion: 'Mini OLT 1U EPON 4 puertos PON (hasta 256 ONUs), 4 GE RJ45 Uplink directo, 1 CONSOLE + 1 MGMT'
    },
    {
      id: 'vsol_1600d4',
      nombre: 'V-SOL V1600D4-DP (4P EPON, 1U)',
      marca: 'V-SOL',
      modelo: 'V1600D4-DP',
      codigo: 'VSOL-V1600D4-DP',
      tecnologia: 'EPON',
      formato: 'compacto',
      puertos_pon: 4,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 64,
      potencia: 4,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'EPON 4P', puertos: 4, indice: 1, potencia: 4 }],
      descripcion: 'OLT Pizza-box 1U EPON 4 puertos PON (hasta 256 ONUs), 4 10GE SFP+, 4 GE RJ45, 1 CONSOLE + 1 MGMT'
    },
    {
      id: 'vsol_1600d8',
      nombre: 'V-SOL V1600D8 (8P EPON, 1U)',
      marca: 'V-SOL',
      modelo: 'V1600D8',
      codigo: 'VSOL-V1600D8',
      tecnologia: 'EPON',
      formato: 'compacto',
      puertos_pon: 8,
      puertos_sfp: 8,
      puertos_rj45_datos: 8,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 64,
      potencia: 4,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'EPON 8P', puertos: 8, indice: 1, potencia: 4 }],
      descripcion: 'OLT Pizza-box 1U EPON 8 puertos PON (hasta 512 ONUs), 8 SFP (4 GE + 4 10GE SFP+), 8 GE RJ45, 1 CONSOLE + 1 MGMT'
    },
    {
      id: 'vsol_1600g0b',
      nombre: 'V-SOL V1600G0-B (4P GPON, 1U)',
      marca: 'V-SOL',
      modelo: 'V1600G0-B',
      codigo: 'VSOL-V1600G0-B',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 4,
      puertos_sfp: 2,
      puertos_rj45_datos: 2,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 4P', puertos: 4, indice: 1, potencia: 6 }],
      descripcion: 'OLT Pizza-box 1U GPON 4 puertos PON (hasta 512 ONUs), 2 10GE SFP+, 2 GE RJ45, 1 CONSOLE + 1 MGMT'
    },
    {
      id: 'vsol_1600g1b',
      nombre: 'V-SOL V1600G1-B (8P GPON, 1U)',
      marca: 'V-SOL',
      modelo: 'V1600G1-B',
      codigo: 'VSOL-V1600G1-B',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 8,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 8P', puertos: 8, indice: 1, potencia: 6 }],
      descripcion: 'OLT Pizza-box 1U GPON 8 puertos PON (hasta 1024 ONUs), 4 SFP (2 GE + 2 10GE SFP+), 4 GE RJ45, 1 CONSOLE + 1 MGMT'
    },
    {
      id: 'vsol_1600g2b',
      nombre: 'V-SOL V1600G2-B (16P GPON, 1U)',
      marca: 'V-SOL',
      modelo: 'V1600G2-B',
      codigo: 'VSOL-V1600G2-B',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 16,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 16P', puertos: 16, indice: 1, potencia: 6 }],
      descripcion: 'OLT Pizza-box 1U GPON 16 puertos PON (hasta 2048 ONUs), 4 10GE SFP+, 4 GE RJ45, 1 CONSOLE + 1 MGMT'
    },
    // ── HUAWEI ──
    {
      id: 'huawei_ea5801e',
      nombre: 'Huawei EA5801E-GP16 (16P GPON, 1U Pizza-box)',
      marca: 'Huawei',
      modelo: 'EA5801E-GP16',
      codigo: 'HUAWEI-EA5801E-GP16',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 16,
      puertos_sfp: 4,
      puertos_rj45_datos: 0,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 16P', puertos: 16, indice: 1, potencia: 6 }],
      descripcion: 'OLT Pizza-box 1U Huawei 16 puertos GPON, 4 10GE/GE SFP+, 1 ETH MGMT + 1 CONSOLE'
    },
    {
      id: 'huawei_ma5608t',
      nombre: 'Huawei SmartAX MA5608T (Modular 2 Slots, 2U)',
      marca: 'Huawei',
      modelo: 'MA5608T',
      codigo: 'HUAWEI-MA5608T',
      tecnologia: 'GPON',
      formato: 'modular',
      puertos_pon: 32,
      puertos_sfp: 4,
      puertos_rj45_datos: 2,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 2,
      numSlots: 2,
      slots_detalle: [
        { slot: 1, tarjeta: 'GPFD 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 2, tarjeta: 'GPFD 16P', puertos: 16, indice: 1, potencia: 6 }
      ],
      descripcion: 'Chasis OLT Mini 2U Huawei MA5608T con 2 slots de servicio para tarjetas GPBD/GPFD (hasta 32 PON)'
    },
    {
      id: 'huawei_ma5800_x2',
      nombre: 'Huawei SmartAX MA5800-X2 (Modular 2 Slots, 2U)',
      marca: 'Huawei',
      modelo: 'MA5800-X2',
      codigo: 'HUAWEI-MA5800-X2',
      tecnologia: 'GPON',
      formato: 'modular',
      puertos_pon: 32,
      puertos_sfp: 8,
      puertos_rj45_datos: 2,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 2,
      numSlots: 2,
      slots_detalle: [
        { slot: 1, tarjeta: 'GPHF 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 2, tarjeta: 'GPHF 16P', puertos: 16, indice: 1, potencia: 6 }
      ],
      descripcion: 'Chasis OLT 2U Huawei MA5800-X2 distribuido con 2 slots para tarjetas GPON/XGS-PON (hasta 32 PON)'
    },
    {
      id: 'huawei_ma5800_x7',
      nombre: 'Huawei SmartAX MA5800-X7 (Modular 7 Slots, 6U)',
      marca: 'Huawei',
      modelo: 'MA5800-X7',
      codigo: 'HUAWEI-MA5800-X7',
      tecnologia: 'GPON',
      formato: 'modular',
      puertos_pon: 64,
      puertos_sfp: 8,
      puertos_rj45_datos: 2,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 6,
      numSlots: 7,
      slots_detalle: [
        { slot: 1, tarjeta: 'GPHF 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 2, tarjeta: 'GPHF 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 3, tarjeta: 'GPHF 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 4, tarjeta: 'GPHF 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 5, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 6, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 7, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 }
      ],
      descripcion: 'Chasis OLT 6U Huawei MA5800-X7 con 7 slots universales de servicio (hasta 112 PON)'
    },
    // ── ZTE ──
    {
      id: 'zte_c610',
      nombre: 'ZTE ZXA10 C610 (16P GPON, 1U Pizza-box)',
      marca: 'ZTE',
      modelo: 'ZXA10 C610',
      codigo: 'ZTE-C610',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 16,
      puertos_sfp: 4,
      puertos_rj45_datos: 0,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 16P', puertos: 16, indice: 1, potencia: 6 }],
      descripcion: 'OLT 1U Pizza-box ZTE TITAN C610 con 16 puertos PON, 4 10GE SFP+, 1 MGMT + 1 CONSOLE'
    },
    {
      id: 'zte_c320',
      nombre: 'ZTE ZXA10 C320 (Modular 2 Slots, 2U)',
      marca: 'ZTE',
      modelo: 'ZXA10 C320',
      codigo: 'ZTE-C320',
      tecnologia: 'GPON',
      formato: 'modular',
      puertos_pon: 32,
      puertos_sfp: 4,
      puertos_rj45_datos: 2,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 2,
      numSlots: 2,
      slots_detalle: [
        { slot: 1, tarjeta: 'GTGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 2, tarjeta: 'GTGH 16P', puertos: 16, indice: 1, potencia: 6 }
      ],
      descripcion: 'Chasis OLT 2U modular ZTE C320 con 2 slots de servicio para tarjetas GTGH/GTGO (hasta 32 PON GPON)'
    },
    {
      id: 'zte_c620',
      nombre: 'ZTE ZXA10 C620 (Modular 2 Slots, 2U TITAN)',
      marca: 'ZTE',
      modelo: 'ZXA10 C620',
      codigo: 'ZTE-C620',
      tecnologia: 'GPON',
      formato: 'modular',
      puertos_pon: 32,
      puertos_sfp: 8,
      puertos_rj45_datos: 2,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 2,
      numSlots: 2,
      slots_detalle: [
        { slot: 1, tarjeta: 'GFGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 2, tarjeta: 'GFGH 16P', puertos: 16, indice: 1, potencia: 6 }
      ],
      descripcion: 'Chasis OLT 2U modular ZTE TITAN C620 con 2 slots de servicio (hasta 32 PON GPON/XGS-PON)'
    },
    {
      id: 'zte_c650',
      nombre: 'ZTE ZXA10 C650 (Modular 7 Slots, 6U TITAN)',
      marca: 'ZTE',
      modelo: 'ZXA10 C650',
      codigo: 'ZTE-C650',
      tecnologia: 'GPON',
      formato: 'modular',
      puertos_pon: 64,
      puertos_sfp: 8,
      puertos_rj45_datos: 2,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 6,
      numSlots: 7,
      slots_detalle: [
        { slot: 1, tarjeta: 'GFGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 2, tarjeta: 'GFGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 3, tarjeta: 'GFGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 4, tarjeta: 'GFGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 5, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 6, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 7, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 }
      ],
      descripcion: 'Chasis OLT 6U modular ZTE TITAN C650 con 7 slots de servicio (hasta 112 PON)'
    },
    {
      id: 'zte_c300',
      nombre: 'ZTE ZXA10 C300 (Modular 14 Slots, 10U)',
      marca: 'ZTE',
      modelo: 'ZXA10 C300',
      codigo: 'ZTE-C300',
      tecnologia: 'GPON',
      formato: 'modular',
      puertos_pon: 64,
      puertos_sfp: 8,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 10,
      numSlots: 14,
      slots_detalle: [
        { slot: 1, tarjeta: 'GTGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 2, tarjeta: 'GTGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 3, tarjeta: 'GTGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 4, tarjeta: 'GTGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 5, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 6, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 7, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 8, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 9, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 10, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 11, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 12, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 13, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 14, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 }
      ],
      descripcion: 'Chasis OLT 10U gran capacidad ZTE C300 con 14 slots de servicio (hasta 224 PON)'
    }
,
    {
      id: 'cdata_fd6000_4g',
      nombre: 'C-Data FD6000-4G (4P GPON, 1U)',
      marca: 'C-Data',
      modelo: 'FD6000-4G',
      codigo: 'CDATA-FD6000-4G',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 4,
      puertos_sfp: 2,
      puertos_rj45_datos: 2,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 512,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 4P', puertos: 4, indice: 1, potencia: 6 }],
      descripcion: 'OLT C-Data FD6000-4G, 4 puertos GPON, 1U, gestión y consola.'
    },
    {
      id: 'cdata_fd6000_8g',
      nombre: 'C-Data FD6000-8G (8P GPON, 1U)',
      marca: 'C-Data',
      modelo: 'FD6000-8G',
      codigo: 'CDATA-FD6000-8G',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 8,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 1024,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 8P', puertos: 8, indice: 1, potencia: 6 }],
      descripcion: 'OLT C-Data FD6000-8G, 8 puertos GPON, 1U, gestión y consola.'
    },
    {
      id: 'cdata_fd6000_16g',
      nombre: 'C-Data FD6000-16G (16P GPON, 1U)',
      marca: 'C-Data',
      modelo: 'FD6000-16G',
      codigo: 'CDATA-FD6000-16G',
      tecnologia: 'GPON',
      formato: 'compacto',
      puertos_pon: 16,
      puertos_sfp: 4,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 2048,
      potencia: 6,
      tamano: 1,
      numSlots: 1,
      slots_detalle: [{ slot: 1, tarjeta: 'GPON 16P', puertos: 16, indice: 1, potencia: 6 }],
      descripcion: 'OLT C-Data FD6000-16G, 16 puertos GPON, 1U, gestión y consola.'
    },
    {
      id: 'zte_c600',
      nombre: 'ZTE ZXA10 C600 (Modular, configurable)',
      marca: 'ZTE',
      modelo: 'ZXA10 C600',
      codigo: 'ZTE-C600',
      tecnologia: 'GPON',
      formato: 'modular',
      puertos_pon: 32,
      puertos_sfp: 8,
      puertos_rj45_datos: 4,
      puerto_mgmt: true,
      puerto_console: true,
      maxClientes: 128,
      potencia: 6,
      tamano: 6,
      numSlots: 8,
      slots_detalle: [
        { slot: 1, tarjeta: 'GTGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 2, tarjeta: 'GTGH 16P', puertos: 16, indice: 1, potencia: 6 },
        { slot: 3, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 4, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 5, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 6, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 7, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 },
        { slot: 8, tarjeta: 'Vacío', puertos: 0, indice: 1, potencia: 0 }
      ],
      descripcion: 'Chasis ZTE C600 modular; ajusta tarjetas y slots según el equipo real.'
    }
  ];

export const PRESETS_ODF = [
    {
      id: 'custom',
      nombre: 'Personalizado / Manual',
      marca: '',
      modelo: '',
      codigo: '',
      bandejas: 2,
      puertos_bandeja: 12,
      puertos: 24,
      tagA: 'A',
      tagB: 'B',
      atenuacion: '',
      tamano: 1,
      descripcion: ''
    },
    {
      id: 'odf_12_1u',
      nombre: 'ODF 12 puertos · 1 bandeja × 12 (1U)',
      marca: '', modelo: 'ODF-12', codigo: 'ODF-12-SC',
      bandejas: 1, puertos_bandeja: 12, puertos: 12,
      tagA: 'A', tagB: 'B', atenuacion: '', tamano: 1,
      descripcion: 'ODF 1U de 12 puertos SC/APC en 1 bandeja de fusión de 12 fibras'
    },
    {
      id: 'odf_24_1u',
      nombre: 'ODF 24 puertos · 2 bandejas × 12 (1U)',
      marca: '', modelo: 'ODF-24', codigo: 'ODF-24-SC',
      bandejas: 2, puertos_bandeja: 12, puertos: 24,
      tagA: 'A', tagB: 'B', atenuacion: '', tamano: 1,
      descripcion: 'ODF 1U de 24 puertos SC/APC en 2 bandejas de fusión de 12 fibras'
    },
    {
      id: 'odf_36_2u',
      nombre: 'ODF 36 puertos · 3 bandejas × 12 (2U)',
      marca: '', modelo: 'ODF-36', codigo: 'ODF-36-SC',
      bandejas: 3, puertos_bandeja: 12, puertos: 36,
      tagA: 'A', tagB: 'B', atenuacion: '', tamano: 2,
      descripcion: 'ODF 2U de 36 puertos SC/APC en 3 bandejas de fusión de 12 fibras'
    },
    {
      id: 'odf_48_2u',
      nombre: 'ODF 48 puertos · 4 bandejas × 12 (2U)',
      marca: '', modelo: 'ODF-48', codigo: 'ODF-48-SC',
      bandejas: 4, puertos_bandeja: 12, puertos: 48,
      tagA: 'A', tagB: 'B', atenuacion: '', tamano: 2,
      descripcion: 'ODF 2U de 48 puertos SC/APC en 4 bandejas de fusión de 12 fibras'
    },
    {
      id: 'odf_72_2u',
      nombre: 'ODF 72 puertos · 6 bandejas × 12 (2U)',
      marca: '', modelo: 'ODF-72', codigo: 'ODF-72-SC',
      bandejas: 6, puertos_bandeja: 12, puertos: 72,
      tagA: 'A', tagB: 'B', atenuacion: '', tamano: 2,
      descripcion: 'ODF 2U de 72 puertos SC/APC en 6 bandejas de fusión de 12 fibras'
    },
    {
      id: 'odf_96_4u',
      nombre: 'ODF 96 puertos · 8 bandejas × 12 (4U)',
      marca: '', modelo: 'ODF-96', codigo: 'ODF-96-SC',
      bandejas: 8, puertos_bandeja: 12, puertos: 96,
      tagA: 'A', tagB: 'B', atenuacion: '', tamano: 4,
      descripcion: 'ODF 4U de 96 puertos SC/APC en 8 bandejas de fusión de 12 fibras'
    },
    {
      id: 'odf_144_4u',
      nombre: 'ODF 144 puertos · 12 bandejas × 12 (4U)',
      marca: '', modelo: 'ODF-144', codigo: 'ODF-144-SC',
      bandejas: 12, puertos_bandeja: 12, puertos: 144,
      tagA: 'A', tagB: 'B', atenuacion: '', tamano: 4,
      descripcion: 'ODF modular 4U de 144 puertos SC/APC en 12 bandejas de fusión de 12 fibras'
    },
    {
      id: 'odf_48x8_2u',
      nombre: 'ODF 48 puertos · 6 bandejas × 8 (2U)',
      marca: '', modelo: 'ODF-48-8P', codigo: 'ODF-48-8P-SC',
      bandejas: 6, puertos_bandeja: 8, puertos: 48,
      tagA: 'A', tagB: 'B', atenuacion: '', tamano: 2,
      descripcion: 'ODF 2U de 48 puertos SC/APC en 6 bandejas de fusión de 8 fibras'
    }
  ];

export const NOMINAL_SPLITTER = Object.freeze({
    '1x2': 3.6, '1x4': 7.3, '1x8': 10.7, '1x16': 13.7, '1x32': 16.9, '1x64': 20.5,
    '2x2': 3.6, '2x4': 7.3, '2x8': 10.7, '2x16': 13.7, '2x32': 16.9,
  });

export const PRESETS_SPLITTER = [
    {
      id: 'custom',
      nombre: 'Personalizado / Manual',
      division: '1x8', clase: 'AF', atenuacion: (NOMINAL_SPLITTER as Record<string, number>)['1x8'],
      marca: '', modelo: '', codigo: '', descripcion: ''
    },
    ...[2, 4, 8, 16, 32, 64].map((n) => ({
      id: `spl_1x${n}`,
      nombre: `Splitter PLC 1x${n} (SC/APC, balanceado)`,
      division: `1x${n}`,
      clase: 'AF',
      atenuacion: (NOMINAL_SPLITTER as Record<string, number>)[`1x${n}`],
      marca: 'Genérico',
      modelo: `PLC-1x${n}-SC/APC`,
      codigo: `SPL-1X${n}`,
      descripcion: `Splitter óptico PLC balanceado 1x${n} con conectores SC/APC; pérdida nominal ${(NOMINAL_SPLITTER as Record<string, number>)[`1x${n}`]} dB.`
    }))
  ];

export const PRESETS_SWITCH = [
    {
      id: 'custom',
      nombre: 'Personalizado / Manual',
      puertos: 24, marca: '', modelo: '', codigo: '', descripcion: ''
    },
    ...[8, 16, 24, 48].map((n) => ({
      id: `sw_${n}`,
      nombre: `Switch ${n} puertos (1U)`,
      puertos: n,
      marca: 'Genérico',
      modelo: `SW-${n}P`,
      codigo: `SW-${n}P`,
      descripcion: `Switch de acceso de ${n} puertos para rack de 1U.`
    }))
  ];


export interface CategoriaCatalogo {
  clave: string
  titulo: string
  color: string
}

/** Catálogo de tipos de objeto (claves reales en BD). */
export const CATS: CategoriaCatalogo[] = [
  { clave: "poste", titulo: "Postes", color: "#8b4513" },
  { clave: "cajanap", titulo: "Cajas NAP", color: "#eab308" },
  { clave: "manga", titulo: "Mangas de Empalme", color: "#a855f7" },
  { clave: "reserva", titulo: "Reservas", color: "#f59e0b" },
  { clave: "armario", titulo: "Armario", color: "#008000" },
  { clave: "cables", titulo: "Cables de Fibra", color: "#0284c7" },
  { clave: "ducto", titulo: "Ductos / Canalización", color: "#ff5722" },
  { clave: "luminaria", titulo: "Luminarias", color: "#eab308" },
  { clave: "odf", titulo: "ODF", color: "#8b5cf6" },
  { clave: "olt", titulo: "OLT", color: "#ef4444" },
  { clave: "switches", titulo: "Switches", color: "#6366f1" },
  { clave: "splitter", titulo: "Splitters", color: "#06b6d4" },
  { clave: "fusion", titulo: "Fusión", color: "#ec4899" },
]

export const DIVISION_POR_DEFECTO = "1x8"

export function divisionDe(props: Record<string, any> | null | undefined): string {
  const p = props || {}
  const declarada = String(p.relacion_division || p.division || "").trim()
  const hallada = declarada.match(/(\d+)\s*[xX]\s*(\d+)/)
  if (hallada) return `${hallada[1]}x${hallada[2]}`
  const salidas = Number(p.salidas)
  if (Number.isFinite(salidas) && salidas > 0) {
    const entradas = Number(p.entradas)
    return `${Number.isFinite(entradas) && entradas > 0 ? entradas : 1}x${salidas}`
  }
  return ""
}

export function nominalDe(division: string): number | null {
  const clave = String(division || "").trim().toLowerCase()
  const valor = (NOMINAL_SPLITTER as Record<string, number>)[clave]
  return valor === undefined ? null : valor
}

export function getCategorias(): Record<string, CategoriaCatalogo> {
  return Object.fromEntries(CATS.map((c) => [c.clave, c]))
}
