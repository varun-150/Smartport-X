package com.smartportx.gateway.filter;

import com.smartportx.common.monitoring.MonitoringNetworkAccess;
import com.smartportx.gateway.error.GatewayProblems;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

import java.util.List;

/**
 * Actuator endpoints are handled by Spring Boot, not by gateway routes, so gateway
 * {@code GlobalFilter}s never see them. This WebFilter closes that gap by applying the
 * same monitoring-network check that {@link JwtEdgeFilter} applies to routed requests.
 */
@Component
public class ActuatorAccessWebFilter implements WebFilter, Ordered {

    private final List<String> allowedNetworks;

    public ActuatorAccessWebFilter(
            @Value("${smartportx.monitoring.allowed-networks:127.0.0.1/32,::1/128,172.16.0.0/12}")
            List<String> allowedNetworks) {
        this.allowedNetworks = allowedNetworks;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        String path = exchange.getRequest().getPath().value();
        if ("/actuator/metrics".equals(path) || "/actuator/prometheus".equals(path)) {
            String remoteAddress = exchange.getRequest().getRemoteAddress() == null
                    ? null
                    : exchange.getRequest().getRemoteAddress().getAddress().getHostAddress();
            if (remoteAddress == null || !MonitoringNetworkAccess.isAllowed(remoteAddress, allowedNetworks)) {
                return GatewayProblems.write(exchange, HttpStatus.FORBIDDEN, "forbidden",
                        "Monitoring endpoints are restricted to configured networks");
            }
        }
        return chain.filter(exchange);
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 10;
    }
}
