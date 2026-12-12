import {
  Activity,
  Baby,
  Bandage,
  Biohazard,
  Bone,
  Brain,
  Building2,
  Droplets,
  HeartHandshake,
  HeartPulse,
  Hospital,
  Ribbon,
  Scissors,
  ShieldCheck,
  Siren,
  Stethoscope,
  Wind,
  type LucideIcon,
} from 'lucide-react';

const SERVICE_ICON_MAP: Readonly<Record<string, LucideIcon>> = {
  'dom-urgences': Siren,
  'dom-reanimation': Activity,
  'dom-bloc-operatoire': Scissors,
  'dom-medecine-interne': Stethoscope,
  'dom-chirurgie': Bandage,
  'dom-pediatrie': Baby,
  'dom-gyneco-obstetrique': HeartHandshake,
  'dom-cardiologie': HeartPulse,
  'dom-pneumologie': Wind,
  'dom-orthopedie': Bone,
  'dom-maladies-infectieuses': Biohazard,
  'dom-nephrologie-hemodialyse': Droplets,
  'dom-oncologie': Ribbon,
  'dom-psychiatrie': Brain,
  'dom-hygiene-prevention': ShieldCheck,
  'dom-soins-primaires': Hospital,
};

/**
 * Returns a calm specialty Lucide icon mapped to the canonical hospital service ID.
 */
export function getHospitalServiceIcon(serviceId: string): LucideIcon {
  return SERVICE_ICON_MAP[serviceId] ?? Building2;
}
