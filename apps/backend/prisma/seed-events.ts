import dotenv from 'dotenv';
import { prisma } from '../src/config/prisma.js';

dotenv.config();

const ORGANIZERS = [
  {
    name: 'Atelier NCPA Collective',
    slug: 'atelier-ncpa',
    description:
      'Producers of intimate acoustic recitals, chamber music salons, and contemporary stage repertory across historic Indian auditoriums.',
    contactEmail: 'curators@atelierncpa.example',
    contactPhone: '+91 22 6622 3737',
    website: 'https://vyora.example/organizers/atelier-ncpa',
  },
  {
    name: 'Craft & Spatial Forum',
    slug: 'craft-spatial-forum',
    description:
      'An independent symposium and workshop group bringing architects, typographers, and civic designers together.',
    contactEmail: 'hello@craftspatial.example',
    contactPhone: '+91 11 4120 9800',
    website: 'https://vyora.example/organizers/craft-spatial-forum',
  },
  {
    name: 'Deccan Cultural Guild',
    slug: 'deccan-cultural-guild',
    description:
      'Seasonal heritage festivals, culinary salons, and twilight sporting gatherings across Jaipur and Hyderabad.',
    contactEmail: 'concierge@deccanguild.example',
    contactPhone: '+91 40 2331 5500',
    website: 'https://vyora.example/organizers/deccan-cultural-guild',
  },
];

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
    organizerSlug: 'atelier-ncpa',
    imageUrl:
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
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
    organizerSlug: 'craft-spatial-forum',
    imageUrl:
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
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
    organizerSlug: 'atelier-ncpa',
    imageUrl:
      'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1200&q=80',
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
    totalCapacity: 40,
    organizerSlug: 'craft-spatial-forum',
    imageUrl:
      'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=1200&q=80',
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
    organizerSlug: 'deccan-cultural-guild',
    imageUrl:
      'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80',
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
    organizerSlug: 'deccan-cultural-guild',
    imageUrl:
      'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=80',
  },
  {
    eventCode: 'VYR-OPN-705',
    name: 'Sunday Courtyard Architecture Walk (Open Entry)',
    description:
      'Complimentary guided architectural walk exploring lime-plaster restoration, shaded verandas, and civic courtyards.',
    venue: 'Kala Ghoda Precinct, Mumbai',
    category: 'OTHER' as const,
    daysAhead: 12,
    ticketPricePaise: 0,
    totalCapacity: 40,
    organizerSlug: 'craft-spatial-forum',
    imageUrl:
      'https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1200&q=80',
  },
];

async function seedEvents(): Promise<void> {
  const orgMap = new Map<string, string>();
  for (const org of ORGANIZERS) {
    const record = await prisma.organizer.upsert({
      where: { slug: org.slug },
      update: {
        name: org.name,
        description: org.description,
        contactEmail: org.contactEmail,
        contactPhone: org.contactPhone,
        website: org.website,
      },
      create: org,
    });
    orgMap.set(org.slug, record.id);
  }

  for (const item of CURATED_EVENTS) {
    const eventDate = new Date(Date.now() + item.daysAhead * 24 * 60 * 60 * 1000);
    const organizerId = orgMap.get(item.organizerSlug) ?? null;

    await prisma.event.upsert({
      where: { eventCode: item.eventCode },
      update: {
        organizerId,
      },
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
        organizerId,
        status: 'ACTIVE',
      },
    });
  }
  console.log(`Seeded ${ORGANIZERS.length} organizers and ${CURATED_EVENTS.length} curated VYORA events.`);
}

seedEvents()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
