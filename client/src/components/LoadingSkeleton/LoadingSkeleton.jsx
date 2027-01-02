import React from "react";
import "./LoadingSkeleton.css";

export function CardSkeletons({ count = 8 }) {
  return <div className="skeleton-card-grid" aria-label="Loading destinations" aria-busy="true">
    {Array.from({ length: count }, (_, index) => <div className="skeleton-card" key={index}>
      <span className="skeleton-block skeleton-card-image" />
      <span className="skeleton-block skeleton-card-line wide" />
      <span className="skeleton-block skeleton-card-line" />
      <span className="skeleton-block skeleton-card-line short" />
    </div>)}
  </div>;
}

export function ProfileSkeleton() {
  return <div className="skeleton-profile" aria-label="Loading profile" aria-busy="true">
    <span className="skeleton-block skeleton-avatar" />
    <div className="skeleton-profile-copy"><span className="skeleton-block skeleton-card-line wide" /><span className="skeleton-block skeleton-card-line" /><span className="skeleton-block skeleton-card-line short" /></div>
  </div>;
}

export function InlineSpinner({ label = "Loading" }) {
  return <span className="inline-spinner" role="status" aria-label={label} />;
}
