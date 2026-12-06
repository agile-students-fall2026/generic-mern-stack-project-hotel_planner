import { useState } from "react";

export default function GoogleHotelPhoto({ photo, hotelName }) {
  const [failedUrl, setFailedUrl] = useState(null);

  if (!photo?.url || photo.url === failedUrl) return <p>Photo unavailable</p>;

  return (
    <figure style={{ margin: "0 1rem" }}>
      <img
        src={photo.url}
        alt={hotelName}
        loading="lazy"
        style={{ display: "block", width: "100%", height: "auto" }}
        onError={() => setFailedUrl(photo.url)}
      />
      {(photo.authorAttributions.length > 0 || photo.googleMapsUri) && (
        <figcaption>
          {photo.authorAttributions.map((author, index) => (
            <span key={author.uri ?? index}>
              {author.photoUri && <img src={author.photoUri} alt="" width="20" height="20" loading="lazy" />}
              {" "}
              {author.uri ? <a href={author.uri}>{author.displayName}</a> : author.displayName}
            </span>
          ))}
          {photo.googleMapsUri && <a href={photo.googleMapsUri}>View photo on Google Maps</a>}
        </figcaption>
      )}
    </figure>
  );
}
