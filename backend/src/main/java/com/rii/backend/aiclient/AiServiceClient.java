package com.rii.backend.aiclient;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * The only class that talks to the internal AI service. Phase 1 exposes just the health probe; parse, extract,
 * embed, generate and evaluate calls are added in later phases (docs/API_SPEC.md §12).
 */
@Component
public class AiServiceClient {

    private static final Logger log = LoggerFactory.getLogger(AiServiceClient.class);

    private final RestClient restClient;

    public AiServiceClient(@Qualifier("aiServiceRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public boolean isHealthy() {
        try {
            AiHealthResponse health =
                    restClient.get().uri("/internal/health").retrieve().body(AiHealthResponse.class);
            return health != null && "UP".equals(health.status());
        } catch (RestClientException ex) {
            log.warn("AI service health check failed: {}", ex.getClass().getSimpleName());
            return false;
        }
    }

    record AiHealthResponse(String status, String service) {}
}
