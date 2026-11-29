package com.smartportx.integration.event;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartportx.common.event.DomainEvent;
import org.springframework.amqp.rabbit.core.RabbitTemplate;

public class RabbitEventTransport implements EventTransport {

    private final RabbitTemplate rabbitTemplate;
    private final ObjectMapper objectMapper;
    private final String exchange;

    public RabbitEventTransport(RabbitTemplate rabbitTemplate, ObjectMapper objectMapper, String exchange) {
        this.rabbitTemplate = rabbitTemplate;
        this.objectMapper = objectMapper;
        this.exchange = exchange;
    }

    @Override
    public void publish(DomainEvent<?> event) {
        try {
            byte[] body = objectMapper.writeValueAsBytes(event);
            rabbitTemplate.convertAndSend(exchange, event.eventType(), body);
        } catch (Exception e) {
            throw new IllegalStateException("Domain event publication failed", e);
        }
    }
}
