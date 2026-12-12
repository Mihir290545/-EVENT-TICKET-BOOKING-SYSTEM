import dotenv from 'dotenv';
import { prisma } from '../src/config/prisma.js';

dotenv.config();

const CURATED_EVENTS = [
  {
    eventCode: 'VYR-CON-101',
    name: 'Nocturne in Terracotta: Chamber Strings',
    description:
      'An intimate candlelit performance by a 14-piece string ensemble performing Ravel, Vivaldi, and contemporary Indian chamber compositions.',
    venue: 'Royal Opera House, Mumbai',
    category: 'CONCERT' as const,
    daysAhead: 14,
    ticketPricePaise: 185000,
    totalCapacity: 180,
    imageUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
  },
  {
    eventCode: 'VYR-CNF-204',
    name: 'Craft & Architecture Forum 2027',
    description:
      'A full-day symposium uniting spatial designers, tactile material researchers, and urbanists around sustainable civic spaces.',
    venue: 'India Habitat Centre, New Delhi',
    category: 'CONFERENCE' as const,
    daysAhead: 21,
    ticketPricePaise: 240000,
    totalCapacity: 240,
    imageUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
  },
  {
    eventCode: 'VYR-THE-309',
    name: 'The Cedar Pavilion — Three Acts',
    description:
      'An acclaimed original play exploring memory, migration, and heirloom architecture in a warm minimalist stage setting.',
    venue: 'Ranga Shankara, Bengaluru',
    category: 'THEATRE' as const,
    daysAhead: 9,
    ticketPricePaise: 95000,
    totalCapacity: 140,
    imageUrl: 'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1200&q=80',
  },
  {
    eventCode: 'VYR-WRK-412',
    name: 'Botanical Letterpress & Risograph Atelier',
    description:
      'Hands-on weekend printmaking workshop covering paper grain, soy inks, and limited-edition editorial broadsides.',
    venue: 'Alipore Studio, Kolkata',
    category: 'WORKSHOP' as const,
    daysAhead: 17,
    ticketPricePaise: 120000,
    totalCapacity: 28,
    imageUrl: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=1200&q=80',
  },
  {
    eventCode: 'VYR-FES-518',
    name: 'Solstice Courtyard Music & Culinary Salon',
    description:
      'Two evenings of acoustic folk-jazz ensembles paired with seasonal tasting menus in a restored heritage courtyard.',
    venue: 'Jawahar Kala Kendra, Jaipur',
    category: 'FESTIVAL' as const,
    daysAhead: 28,
    ticketPricePaise: 320000,
    totalCapacity: 300,
    imageUrl: 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80',
  },
  {
    eventCode: 'VYR-SPT-602',
    name: 'Deccan Twilight Polo & Equestrian Cup',
    description:
      'Championship invitational evening match under floodlights with pavilion seating and twilight brass accompaniment.',
    venue: 'Bison Polo Grounds, Hyderabad',
    category: 'SPORTS' as const,
    daysAhead: 35,
    ticketPricePaise: 150000,
    totalCapacity: 400,
    imageUrl: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=80',
  },
];

async function seedEvents(): Promise<void> {
  for (const item of CURATED_EVENTS) {
    const eventDate = new Date(Date.now() + item.daysAhead * 24 * 60 * 60 * 1000);
    await prisma.event.upsert({
      where: { eventCode: item.eventCode },
      update: {},
      create: {
        eventCode: item.eventCode,
        name: item.name,
        description: item.description,
        venue: item.venue,
        category: item.category,
        eventDate,
        ticketPricePaise: item.ticketPricePaise,
        totalCapacity: item.totalCapacity,
        seatsAvailable: item.totalCapacity,
        imageUrl: item.imageUrl,
        status: 'ACTIVE',
      },
    });
  }
  console.log(`Seeded ${CURATED_EVENTS.length} curated upcoming VYORA events.`);
}

seedEvents()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
