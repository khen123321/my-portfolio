import React, { useCallback, useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom";
import useDialogBehavior from "../hooks/useDialogBehavior.js";

export default function MediaGallery({ mediaItems }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  useDialogBehavior({
    isOpen: isModalOpen,
    onDismiss: closeModal,
    dialogRef,
    initialFocusRef: closeButtonRef,
  });

  useEffect(() => {
    if (!isModalOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isModalOpen]);

  if (!mediaItems || mediaItems.length === 0) return null;

  const getUrl = (item) => (typeof item === "object" ? item.url : item);
  const getCaption = (item) => (typeof item === "object" ? item.caption : null);
  const getAlt = (item) => (typeof item === "object" ? item.alt : null);
  const getPrototypeUrl = (item) => (typeof item === "object" ? item.prototypeUrl : null);
  const isVideo = (url) => {
    if (!url) return false;
    return url.includes("drive.google.com") || url.includes("youtube") || url.includes("vimeo") || url.includes("figma.com") || url.endsWith(".mp4");
  };
  const isFigma = (url) => url && url.includes("figma.com");

  const currentItem = mediaItems[currentIndex];
  const currentUrl = getUrl(currentItem);
  const currentCaption = getCaption(currentItem);
  const currentAlt = getAlt(currentItem);
  const currentPrototypeUrl = getPrototypeUrl(currentItem);
  const itemIsVideo = isVideo(currentUrl);
  const itemIsFigma = isFigma(currentUrl) || Boolean(currentPrototypeUrl);

  const nextSlide = (event) => {
    event.stopPropagation();
    setCurrentIndex((index) => (index + 1) % mediaItems.length);
  };

  const prevSlide = (event) => {
    event.stopPropagation();
    setCurrentIndex((index) => (index - 1 + mediaItems.length) % mediaItems.length);
  };

  const openModal = () => {
    setIsModalOpen(true);
  };

  const renderContent = (url, isModal = false) => {
    if (isVideo(url)) {
      if (url.endsWith(".mp4")) {
        return (
          <video src={url} className="gallery-media" preload="metadata" muted playsInline controls={isModal} />
        );
      }

      return (
        <iframe
          src={url}
          title="Interactive Preview"
          className="gallery-media"
          loading="lazy"
          allow="autoplay; encrypted-media"
          allowFullScreen
        />
      );
    }

    return <img src={url} alt={currentAlt || "Project preview"} className="gallery-media" loading="lazy" decoding="async" />;
  };

  const renderPrototype = () => (
    <iframe
      src={currentPrototypeUrl}
      title={`${currentCaption || "Figma design"} interactive prototype`}
      className="gallery-media"
      allow="fullscreen"
      allowFullScreen
    />
  );

  const modalContent = (
    <div className="gallery-modal-overlay" onClick={closeModal}>
      <div
        ref={dialogRef}
        className="gallery-modal-wrapper"
        role="dialog"
        aria-modal="true"
        aria-label={currentPrototypeUrl ? "Interactive Figma prototype" : "Project image preview"}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <button ref={closeButtonRef} className="gallery-close-btn" onClick={closeModal} aria-label="Close media preview" type="button">x</button>
        <div className="gallery-modal-media">
          {currentPrototypeUrl ? renderPrototype() : renderContent(currentUrl, true)}
        </div>
        {currentCaption && (
          <div className="gallery-info-panel">
            <span className="meta-label">Image Details</span>
            <p>{currentCaption}</p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div className="gallery-container">
        {itemIsVideo ? (
          <div className={`gallery-frame ${itemIsFigma ? "figma-frame" : "default-frame"}`}>
            {renderContent(currentUrl)}
            <span className="preview-badge">{itemIsFigma ? "Figma" : "Video"}</span>
            {mediaItems.length > 1 && (
              <>
                <button className="gallery-nav-btn" onClick={prevSlide} type="button" aria-label="Previous media" style={{ left: "10px" }}>{"<"}</button>
                <button className="gallery-nav-btn" onClick={nextSlide} type="button" aria-label="Next media" style={{ right: "10px" }}>{">"}</button>
              </>
            )}
          </div>
        ) : (
          <button
            className={`gallery-frame default-frame ${itemIsFigma ? "figma-preview-frame" : ""}`}
            type="button"
            onClick={openModal}
            aria-label={currentPrototypeUrl ? `Open ${currentCaption || "Figma"} interactive prototype` : `Open ${currentCaption || "project image"} preview`}
          >
            {renderContent(currentUrl)}
            <span className="preview-badge">{itemIsFigma ? "Figma" : "Preview"}</span>
            <span className="enlarge-hint">{currentPrototypeUrl ? "open prototype" : "expand"}</span>
          </button>
        )}
        <div className="gallery-counter">{currentIndex + 1} / {mediaItems.length}</div>
      </div>
      {isModalOpen && (!itemIsVideo || currentPrototypeUrl) && ReactDOM.createPortal(modalContent, document.body)}
    </>
  );
}
