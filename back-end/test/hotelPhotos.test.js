import { expect } from 'chai';
import request from 'supertest';
import app from '../app.js';

describe('Google hotel photos', () => {
  const demoKey = 'fake-demo-key';
  const photoKey = 'fake-photo-key';
  const envKeys = ['GOOGLE_PLACES_API_KEY', 'GOOGLE_PICTURE_API'];
  const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const places = Array.from({ length: 6 }, (_, index) => ({
    id: `Hotel${index + 1}`,
    displayName: { text: `Hotel ${index + 1}` },
    types: ['hotel'],
  }));
  let calls;

  beforeEach(() => {
    process.env.GOOGLE_PLACES_API_KEY = demoKey;
    process.env.GOOGLE_PICTURE_API = photoKey;
    calls = [];
    globalThis.fetch = async (url, options) => {
      const { pathname, searchParams } = new URL(url);
      const fieldMask = options.headers['X-Goog-FieldMask'];
      calls.push({ pathname, searchParams, fieldMask, key: options.headers['X-Goog-Api-Key'] });

      if (pathname === '/v1/places:searchText') return Response.json({ places });

      const [, , , id, , photoName] = pathname.split('/');
      if (fieldMask === 'photos') {
        if (id === 'Hotel5') return Response.json({});
        return Response.json({
          photos: [
            {
              name: `places/${id}/photos/first`,
              authorAttributions: [{ displayName: 'Photo Author' }],
              googleMapsUri: 'https://maps.google.com/example-photo',
            },
            { name: `places/${id}/photos/second` },
          ],
        });
      }
      if (photoName) {
        if (id === 'Hotel4') return new Response(null, { status: 429 });
        return Response.json({ photoUri: `https://example.test/${id}.jpg` });
      }
      return Response.json({ ...places[0], googleMapsUri: 'https://maps.google.com/example-hotel' });
    };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    for (const key of envKeys) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  });

  it('uses the photo key only for the first image of each of the five search results', async () => {
    const { body } = await request(app).get('/api/hotels/search').query({ q: 'Paris' }).expect(200);

    expect(calls[0].key).to.equal(demoKey);
    expect(body.hotels).to.have.length(5);
    expect(body.hotels[0].photo).to.deep.equal({
      url: 'https://example.test/Hotel1.jpg',
      authorAttributions: [{ displayName: 'Photo Author' }],
      googleMapsUri: 'https://maps.google.com/example-photo',
    });
    expect(body.hotels[3].photo).to.equal(null);
    expect(body.hotels[4].photo).to.equal(null);

    const metadata = calls.filter(({ fieldMask }) => fieldMask === 'photos');
    expect(metadata).to.have.length(5);
    const media = calls.filter(({ pathname }) => pathname.endsWith('/media'));
    expect(media).to.have.length(4);
    for (const call of media) {
      expect(call.pathname).to.match(/\/photos\/first\/media$/);
      expect(call.searchParams.get('skipHttpRedirect')).to.equal('true');
    }
    expect([...metadata, ...media].every(({ key }) => key === photoKey)).to.equal(true);
  });

  it('fetches no photos when no photo key is configured', async () => {
    delete process.env.GOOGLE_PICTURE_API;
    const { body } = await request(app).get('/api/hotels/search').query({ q: 'Paris' }).expect(200);

    expect(calls).to.have.length(1);
    expect(body.hotels[0]).not.to.have.property('photo');
  });

  it('keeps hotel details on the demo key without requesting another image', async () => {
    await request(app).get('/api/hotels/google-Hotel1').expect(200);

    expect(calls).to.have.length(1);
    expect(calls[0].key).to.equal(demoKey);
    expect(calls[0].fieldMask).not.to.include('photos');
  });
});
