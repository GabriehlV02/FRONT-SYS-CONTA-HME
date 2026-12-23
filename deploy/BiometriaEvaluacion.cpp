#include "sigfm.h"
#include <opencv2/core.hpp>
#include <algorithm>
#include <array>
#include <cstdint>
#include <iostream>
#include <memory>
#include <sstream>
#include <stdexcept>
#include <vector>
#include <unistd.h>

using Muestra = std::vector<unsigned char>;
using Plantilla = std::unique_ptr<SigfmImgInfo, decltype(&sigfm_free_info)>;

uint32_t entero(const unsigned char* bytes) {
    return uint32_t(bytes[0]) | uint32_t(bytes[1]) << 8 | uint32_t(bytes[2]) << 16 | uint32_t(bytes[3]) << 24;
}

Muestra leer() {
    std::array<unsigned char, 4> cabecera{};
    if (!std::cin.read(reinterpret_cast<char*>(cabecera.data()), 4)) throw std::runtime_error("Falta cabecera de muestra");
    auto cantidad = entero(cabecera.data());
    if (cantidad < 32 || cantidad > 4194304) throw std::runtime_error("Tamano BIR invalido");
    Muestra bir(cantidad);
    if (!std::cin.read(reinterpret_cast<char*>(bir.data()), cantidad)) throw std::runtime_error("Muestra incompleta");
    auto tamano = entero(bir.data() + 16), inicio = entero(bir.data() + 20);
    if (tamano != 8024 || inicio < 32 || uint64_t(inicio) + tamano > bir.size()) throw std::runtime_error("Formato de fabricante CS9711 no reconocido");
    return Muestra(bir.begin() + inicio, bir.begin() + inicio + tamano);
}

void evaluar(const std::vector<Muestra>& muestras, bool entrelazado, std::ostream& salida) {
    std::vector<Plantilla> plantillas;
    salida << "{\"distribucion\":\"" << (entrelazado ? "cs9711_entrelazado" : "filas_directas") << "\",\"ancho\":68,\"alto\":118,\"puntos\":[";
    for (size_t i = 0; i < muestras.size(); i++) {
        Muestra imagen(8024);
        if (entrelazado) {
            for (size_t y = 0; y < 236; y++) for (size_t x = 0; x < 34; x++) imagen[(y / 2) * 68 + x * 2 + y % 2] = muestras[i][y * 34 + x];
        } else imagen = muestras[i];
        Plantilla plantilla(sigfm_extract(imagen.data(), 68, 118), sigfm_free_info);
        std::fill(imagen.begin(), imagen.end(), 0);
        if (!plantilla) throw std::runtime_error("No se pudo extraer la plantilla SIGFM");
        if (i) salida << ',';
        salida << sigfm_keypoints_count(plantilla.get());
        plantillas.push_back(std::move(plantilla));
    }
    salida << "],\"matriz\":[";
    int minimoMismo = INT32_MAX, maximoDistinto = 0;
    for (size_t i = 0; i < plantillas.size(); i++) {
        if (i) salida << ',';
        salida << '[';
        for (size_t j = 0; j < plantillas.size(); j++) {
            int score = sigfm_keypoints_count(plantillas[i].get()) < 2 || sigfm_keypoints_count(plantillas[j].get()) < 2
                ? 0 : sigfm_match_score(plantillas[i].get(), plantillas[j].get());
            if (score < 0) throw std::runtime_error("Error de comparacion SIGFM");
            if (j) salida << ',';
            salida << score;
            if (i != j && i / 3 == j / 3) minimoMismo = std::min(minimoMismo, score);
            if (i / 3 != j / 3) maximoDistinto = std::max(maximoDistinto, score);
        }
        salida << ']';
    }
    salida << "],\"minimo_mismo_dedo\":" << minimoMismo << ",\"maximo_dedos_distintos\":" << maximoDistinto
              << ",\"separacion_en_estas_muestras\":" << (minimoMismo > maximoDistinto ? "true" : "false") << '}';
}

int main() {
    try {
        alarm(90);
        cv::setNumThreads(1);
        std::vector<Muestra> muestras;
        for (int i = 0; i < 6; i++) muestras.push_back(leer());
        if (std::cin.peek() != std::char_traits<char>::eof()) throw std::runtime_error("Hay datos adicionales");
        std::ostringstream informe;
        informe << "{\"motor\":\"SIGFM\",\"revision\":\"3c93fc2\",\"opencv\":\"" << CV_VERSION << "\",\"orden\":[\"A1\",\"A2\",\"A3\",\"B1\",\"B2\",\"B3\"],\"autoriza_login\":false,\"evaluaciones\":[";
        evaluar(muestras, false, informe);
        informe << ',';
        evaluar(muestras, true, informe);
        informe << "]}";
        std::cout << informe.str() << std::endl;
        for (auto& muestra : muestras) std::fill(muestra.begin(), muestra.end(), 0);
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "Evaluacion rechazada: " << error.what() << std::endl;
        return 1;
    }
}
