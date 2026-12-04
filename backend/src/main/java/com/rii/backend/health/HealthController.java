package com.rii.backend.health;

import com.rii.backend.aiclient.AiServiceClient;
import com.rii.backend.config.AppProperties;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public health endpoints. Their response shapes are a contract: Docker health checks and the router
 * (docs/ARCHITECTURE.md §7.3) depend on them, so change them only together with those consumers.
 */
@RestController
@RequestMapping("/api/v1/health")
public class HealthController {

    private final AppProperties props;
    private final DatabaseProbe database;
    private final AiServiceClient aiService;

    public HealthController(AppProperties props, DatabaseProbe database, AiServiceClient aiService) {
        this.props = props;
        this.database = database;
        this.aiService = aiService;
    }

    /** Liveness: the process is up. Never touches dependencies, so a slow DB cannot make it fail. */
    @GetMapping
    public HealthResponse health() {
        return new HealthResponse("UP", "backend", props.env(), props.version());
    }

    /** Readiness: this origin can serve real traffic (DB and AI service reachable). Used by the router. */
    @GetMapping("/ready")
    public ResponseEntity<ReadinessResponse> ready() {
        Map<String, String> checks = new LinkedHashMap<>();
        checks.put("database", status(database.isHealthy()));
        checks.put("aiService", status(aiService.isHealthy()));
        boolean allUp = checks.values().stream().allMatch("UP"::equals);
        ReadinessResponse body = new ReadinessResponse(status(allUp), props.env(), checks);
        return ResponseEntity.status(allUp ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
                .body(body);
    }

    private static String status(boolean up) {
        return up ? "UP" : "DOWN";
    }

    public record HealthResponse(String status, String service, String servedBy, String version) {}

    public record ReadinessResponse(String status, String servedBy, Map<String, String> checks) {}
}
