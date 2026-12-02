'use strict';

const ROUTES = [
  {
    id: 'R-M1',
    line: 'Blue Line',
    mode: 'metro',
    origin: 'Central Station',
    destination: 'Airport Terminal 2',
    stops: ['Central Station', 'Civic Center', 'Tech Park', 'Harbor Gate', 'Airport Terminal 2'],
    durationMinutes: 34,
    frequencyMinutes: 6
  },
  {
    id: 'R-M2',
    line: 'Green Line',
    mode: 'metro',
    origin: 'Northgate',
    destination: 'University Campus',
    stops: ['Northgate', 'Riverfront', 'Central Station', 'Museum Quarter', 'University Campus'],
    durationMinutes: 26,
    frequencyMinutes: 8
  },
  {
    id: 'R-B42',
    line: 'Bus 42',
    mode: 'bus',
    origin: 'Civic Center',
    destination: 'Harbor Gate',
    stops: ['Civic Center', 'Old Town', 'Market Square', 'Harbor Gate'],
    durationMinutes: 22,
    frequencyMinutes: 12
  },
  {
    id: 'R-R3',
    line: 'Commuter Rail R3',
    mode: 'rail',
    origin: 'Central Station',
    destination: 'Eastside Depot',
    stops: ['Central Station', 'Midtown Junction', 'Oakwood', 'Eastside Depot'],
    durationMinutes: 40,
    frequencyMinutes: 20
  }
];

const DISRUPTIONS = [
  {
    id: 'DIS-2026-101',
    line: 'Blue Line',
    severity: 'major',
    status: 'active',
    title: 'Signal fault near Tech Park',
    affectedStops: ['Tech Park', 'Harbor Gate'],
    advisory: 'Expect 12-15 minute delays toward Airport Terminal 2. Use Bus 42 between Civic Center and Harbor Gate.',
    updatedAt: '2026-12-02T09:15:00Z'
  },
  {
    id: 'DIS-2026-102',
    line: 'Commuter Rail R3',
    severity: 'minor',
    status: 'active',
    title: 'Single-track maintenance at Oakwood',
    affectedStops: ['Oakwood'],
    advisory: 'Trains operating 5 minutes behind schedule during off-peak hours.',
    updatedAt: '2026-12-02T08:40:00Z'
  }
];

module.exports = {
  ROUTES,
  DISRUPTIONS
};
