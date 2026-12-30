FROM rust:1.83-alpine AS builder
RUN apk add --no-cache musl-dev
WORKDIR /app
COPY crates/ ./crates/
RUN cargo build --release --manifest-path crates/Cargo.toml --bin ummah-sync-server

FROM alpine:3.20
RUN apk add --no-cache ca-certificates
COPY --from=builder /app/crates/target/release/ummah-sync-server /usr/local/bin/ummah-sync-server
ENV PORT=3002
EXPOSE 3002
CMD ["ummah-sync-server"]
