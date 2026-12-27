# Jarvis OS: Bazzite (GNOME, Nvidia open driver) plus our own home screen, ASUS tools and safety guards.
ARG BASE=ghcr.io/ublue-os/bazzite-gnome-nvidia-open:stable
FROM scratch AS ctx
COPY build /build
COPY files /files
COPY home /home-app
COPY link /link

FROM ${BASE}
ARG JARVIS_VERSION=dev
RUN --mount=type=bind,from=ctx,source=/,target=/ctx \
    --mount=type=tmpfs,target=/tmp \
    JARVIS_VERSION=${JARVIS_VERSION} bash /ctx/build/build.sh
RUN bash /usr/libexec/jarvis-os/image-check && bootc container lint
LABEL org.opencontainers.image.version=${JARVIS_VERSION} org.opencontainers.image.source=https://github.com/Finassassins/jarvis-os
