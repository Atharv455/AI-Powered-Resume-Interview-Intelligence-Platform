package com.rii.backend.aiclient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.rii.backend.common.web.RequestIdFilter;
import com.rii.backend.config.AppProperties;
import java.net.URI;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class AiServiceClientTest {

    private MockRestServiceServer server;
    private AiServiceClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        AppProperties.AiService props = new AppProperties.AiService(
                URI.create("http://ai-service:8000"), "secret-token", Duration.ofSeconds(1), Duration.ofSeconds(1));
        client = new AiServiceClient(AiServiceClientConfig.create(builder, props));
    }

    @AfterEach
    void tearDown() {
        MDC.clear();
    }

    @Test
    void sendsInternalTokenAndRequestIdAndReportsUp() {
        String requestId = UUID.randomUUID().toString();
        MDC.put(RequestIdFilter.MDC_KEY, requestId);
        server.expect(requestTo("http://ai-service:8000/internal/health"))
                .andExpect(header("X-Internal-Token", "secret-token"))
                .andExpect(header("X-Request-Id", requestId))
                .andRespond(withSuccess("{\"status\":\"UP\",\"service\":\"ai-service\"}", MediaType.APPLICATION_JSON));

        assertThat(client.isHealthy()).isTrue();
        server.verify();
    }

    @Test
    void serverErrorMeansUnhealthy() {
        server.expect(requestTo("http://ai-service:8000/internal/health")).andRespond(withServerError());

        assertThat(client.isHealthy()).isFalse();
    }
}
