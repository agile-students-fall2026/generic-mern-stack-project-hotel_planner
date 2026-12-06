const placeFields = ['id', 'displayName', 'formattedAddress', 'attributions'];
const cityQueries = new Map([
  ['paris', 'hotels in Paris, France'],
  ['new york', 'hotels in New York City, USA'],
]);

export const googleHotelPrefix = 'google-';
export const hotelSearchLimit = 5;

async function requestPlaceData(apiKey, path, fields, body, signal = AbortSignal.timeout(8000)) {
  const response = await fetch(`https://places.googleapis.com/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      ...(fields && { 'X-Goog-FieldMask': fields.join(',') }),
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const error = new Error('Google Places request failed');
    error.status = response.status;
    throw error;
  }

  return response.json();
}

function toHotel(place) {
  return {
    id: `${googleHotelPrefix}${place.id}`,
    name: place.displayName.text,
    location: place.formattedAddress ?? '',
    source: 'google',
    attributions: place.attributions ?? [],
  };
}

export async function searchGoogleHotels(apiKey, query, photoKey) {
  const { places = [] } = await requestPlaceData(
    apiKey,
    'places:searchText',
    [...placeFields, 'types'].map((field) => `places.${field}`),
    {
      textQuery: cityQueries.get(query.toLowerCase()) ?? query,
      includedType: 'hotel',
      strictTypeFiltering: true,
      pageSize: hotelSearchLimit,
    },
  );

  const hotels = places
    .filter((place) => place.id && place.displayName?.text &&
      (place.types?.includes('lodging') || place.types?.includes('hotel')))
    .slice(0, hotelSearchLimit)
    .map(toHotel);

  if (!photoKey) return hotels;

  return Promise.all(hotels.map(async (hotel) => ({
    ...hotel,
    photo: await getGoogleHotelPhoto(photoKey, hotel.id.slice(googleHotelPrefix.length))
      .catch(() => null),
  })));
}

export async function getGoogleHotel(apiKey, placeId) {
  const place = await requestPlaceData(
    apiKey,
    `places/${encodeURIComponent(placeId)}`,
    [...placeFields, 'googleMapsUri'],
  );
  return { ...toHotel(place), googleMapsUri: place.googleMapsUri };
}

export async function getGoogleHotelPhoto(photoKey, placeId) {
  const signal = AbortSignal.timeout(3000);
  const { photos } = await requestPlaceData(
    photoKey,
    `places/${encodeURIComponent(placeId)}`,
    ['photos'],
    undefined,
    signal,
  );
  const photo = photos?.[0];
  if (!photo?.name) return null;

  const { photoUri } = await requestPlaceData(
    photoKey,
    `${photo.name}/media?maxWidthPx=640&skipHttpRedirect=true`,
    undefined,
    undefined,
    signal,
  );
  if (!photoUri) return null;

  return {
    url: photoUri,
    authorAttributions: photo.authorAttributions ?? [],
    googleMapsUri: photo.googleMapsUri,
  };
}
