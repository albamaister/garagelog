import { Language } from '@/types';

export const translations = {
  es: {
    // Login
    login: {
      tagline: 'Mantenimiento vehicular inteligente',
      subtitle: 'Registra tus servicios con tu voz. Simple.',
      googleButton: 'Iniciar sesión con Google',
      appleButton: 'Iniciar sesión con Apple',
      terms: 'Al continuar, aceptas nuestros Términos y Política de Privacidad',
    },
    // Home
    home: {
      freeAccount: 'Cuenta Gratuita',
      upgradePremium: 'Mejorar a Premium',
      tapToRecord: 'Toca para registrar',
      nextService: 'Próximo servicio',
      nextServiceValue: 'Cambio de aceite',
      estimatedIn: 'Estimado en ~500 km',
      maintainanceAlert: 'Alerta de Mantenimiento Preventivo',
      alertDesc: 'Tu próximo cambio de aceite está cerca',
      viewPartsAmazon: 'Ver repuestos compatibles en Amazon',
      findShopsNearby: 'Encontrar talleres cerca',
      selectVehicle: 'Seleccionar vehículo',
    },
    // Listening modal
    listening: {
      listening: 'Escuchando...',
      recognized: 'Reconocido',
      action: 'Acción',
      part: 'Pieza',
      mileage: 'Kilometraje',
      save: 'Guardar',
      cancel: 'Cancelar',
      km: 'km',
    },
    // History
    history: {
      title: 'Historial',
      exportPdf: 'Exportar Reporte Certificado (PDF)',
      locked: 'Premium',
      price: '$4.99',
      noRecords: 'No hay registros aún',
      mileage: 'Km',
    },
    // Tabs
    tabs: {
      home: 'Inicio',
      history: 'Historial',
    },
    // Common
    common: {
      language: 'Idioma',
      close: 'Cerrar',
    },
  },
  en: {
    login: {
      tagline: 'Smart vehicle maintenance',
      subtitle: 'Log your services with your voice. Simple.',
      googleButton: 'Sign in with Google',
      appleButton: 'Sign in with Apple',
      terms: 'By continuing, you agree to our Terms and Privacy Policy',
    },
    home: {
      freeAccount: 'Free Account',
      upgradePremium: 'Upgrade to Premium',
      tapToRecord: 'Tap to record',
      nextService: 'Next service',
      nextServiceValue: 'Oil change',
      estimatedIn: 'Estimated in ~500 km',
      maintainanceAlert: 'Preventive Maintenance Alert',
      alertDesc: 'Your next oil change is coming up',
      viewPartsAmazon: 'View compatible parts on Amazon',
      findShopsNearby: 'Find shops nearby',
      selectVehicle: 'Select vehicle',
    },
    listening: {
      listening: 'Listening...',
      recognized: 'Recognized',
      action: 'Action',
      part: 'Part',
      mileage: 'Mileage',
      save: 'Save',
      cancel: 'Cancel',
      km: 'km',
    },
    history: {
      title: 'History',
      exportPdf: 'Export Certified Report (PDF)',
      locked: 'Premium',
      price: '$4.99',
      noRecords: 'No records yet',
      mileage: 'mi',
    },
    tabs: {
      home: 'Home',
      history: 'History',
    },
    common: {
      language: 'Language',
      close: 'Close',
    },
  },
};

export type TranslationDict = typeof translations['es'];
