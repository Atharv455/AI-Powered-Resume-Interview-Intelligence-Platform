package com.rii.backend.health;

import static org.hamcrest.Matchers.matchesPattern;
import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rii.backend.aiclient.AiServiceClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** Boots the full application context (no real DB or AI service needed) and exercises the health contract. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class HealthControllerTest {

    private static final String UUID_REGEX = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

    @Autowired
    MockMvc mvc;

    @MockitoBean
    DatabaseProbe database;

    @MockitoBean
    AiServiceClient aiService;

    @Test
    void healthReturnsStableContract() throws Exception {
        mvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.service").value("backend"))
                .andExpect(jsonPath("$.servedBy").value("test"))
                .andExpect(jsonPath("$.version").isNotEmpty())
                .andExpect(header().string("X-Request-Id", matchesPattern(UUID_REGEX)));
    }

    @Test
    void readyIsUpWhenDatabaseAndAiServiceAreUp() throws Exception {
        given(database.isHealthy()).willReturn(true);
        given(aiService.isHealthy()).willReturn(true);

        mvc.perform(get("/api/v1/health/ready"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.checks.database").value("UP"))
                .andExpect(jsonPath("$.checks.aiService").value("UP"));
    }

    @Test
    void readyIs503WhenAnyDependencyIsDown() throws Exception {
        given(database.isHealthy()).willReturn(false);
        given(aiService.isHealthy()).willReturn(true);

        mvc.perform(get("/api/v1/health/ready"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value("DOWN"))
                .andExpect(jsonPath("$.checks.database").value("DOWN"));
    }

    @Test
    void validIncomingRequestIdIsEchoedAndInvalidOneIsReplaced() throws Exception {
        String id = "3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b";
        mvc.perform(get("/api/v1/health").header("X-Request-Id", id)).andExpect(header().string("X-Request-Id", id));

        mvc.perform(get("/api/v1/health").header("X-Request-Id", "evil\nlog-line"))
                .andExpect(header().string("X-Request-Id", matchesPattern(UUID_REGEX)));
    }
}
