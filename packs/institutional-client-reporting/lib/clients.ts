// The six fictional clients (also in CORE.CLIENTS). Static so the picker renders instantly.
import type { ClientId } from './icr-data';

export const CLIENTS: { id: ClientId; name: string; short: string; type: string }[] = [
  { id: 'C01', name: "Quellmar Municipal Employees' Retirement System", short: 'Quellmar MERS', type: 'Pension' },
  { id: 'C02', name: 'Brindlecourt University Endowment', short: 'Brindlecourt Endowment', type: 'Endowment' },
  { id: 'C03', name: 'Osterleigh Mutual Life', short: 'Osterleigh Mutual Life', type: 'Insurer' },
  { id: 'C04', name: "Fenwarren Firefighters' Pension Fund", short: 'Fenwarren Firefighters', type: 'Pension' },
  { id: 'C05', name: 'Halvestone Foundation', short: 'Halvestone Foundation', type: 'Endowment' },
  { id: 'C06', name: 'Marrowind Casualty Insurance', short: 'Marrowind Casualty', type: 'Insurer' },
];
export const clientName = (id: ClientId) => CLIENTS.find((c) => c.id === id)?.name ?? id;
