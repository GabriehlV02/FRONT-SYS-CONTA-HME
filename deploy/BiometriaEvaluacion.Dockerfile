FROM debian:bookworm-slim AS compilacion
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl g++ libopencv-core-dev libopencv-features2d-dev libopencv-imgcodecs-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/evaluacion
RUN curl -fsSL https://codeload.github.com/archeYR/libfprint-CS9711/tar.gz/3c93fc2da6347624fc9c2d2f36a38fec64f99835 \
    | tar -xz --strip-components=1 \
    && sed -i 's@#include <opencv2/opencv.hpp>@#include <opencv2/core.hpp>\n#include <set>\n#include <cmath>@' libfprint/sigfm/sigfm.cpp
COPY BiometriaEvaluacion.cpp .
RUN g++ -std=c++17 -O2 -I/usr/include/opencv4 -Ilibfprint/sigfm \
    BiometriaEvaluacion.cpp libfprint/sigfm/sigfm.cpp -o evaluar \
    -lopencv_features2d -lopencv_imgcodecs -lopencv_core
RUN mkdir -p /runtime/opt/evaluacion/fuentes \
    && cp evaluar /runtime/opt/evaluacion/ \
    && cp COPYING libfprint/sigfm/*.h libfprint/sigfm/*.hpp libfprint/sigfm/*.cpp /runtime/opt/evaluacion/fuentes/ \
    && for biblioteca in $(ldd evaluar | awk '/=> \// {print $3} /^[[:space:]]*\// {print $1}'); do \
        cp -L --parents "$biblioteca" /runtime/; \
    done
FROM scratch
COPY --from=compilacion /runtime/ /
USER 65534:65534
ENTRYPOINT ["/opt/evaluacion/evaluar"]
